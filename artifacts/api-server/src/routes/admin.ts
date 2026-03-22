import { Router } from 'express';
import { db, usersTable, cryptoPaymentsTable, guildSettingsTable } from '@workspace/db';
import { eq, sql, ilike, or, desc, count } from 'drizzle-orm';

const router = Router();

// ── Admin auth middleware ─────────────────────────────────────────────────────

function requireAdmin(req: any, res: any, next: any) {
  const user = req.session?.user;
  if (!user) return res.status(401).json({ error: 'Not authenticated' });

  const adminIds = (process.env.ADMIN_USER_IDS ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (!adminIds.includes(user.id)) {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
}

router.use(requireAdmin);

// ── GET /api/admin/me — check admin status ────────────────────────────────────

router.get('/me', (req: any, res) => {
  res.json({ ok: true, userId: req.session.user.id });
});

// ── GET /api/admin/stats ──────────────────────────────────────────────────────

router.get('/stats', async (_req, res) => {
  try {
    const [totalUsers] = await db.select({ count: count() }).from(usersTable);

    const premiumStripe = await db.execute(
      sql`SELECT COUNT(*) as c FROM users WHERE stripe_subscription_id IS NOT NULL`
    );
    const premiumPaypal = await db.execute(
      sql`SELECT COUNT(*) as c FROM users WHERE paypal_subscription_id IS NOT NULL`
    );

    const [cryptoTotal]  = await db.select({ count: count() }).from(cryptoPaymentsTable);
    const [cryptoPaid]   = await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments WHERE status = 'paid'`);
    const [cryptoPending]= await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments WHERE status = 'pending'`);

    const [guildsCount] = await db.select({ count: count() }).from(guildSettingsTable);

    const [recentUsers] = await db.execute(
      sql`SELECT COUNT(*) as c FROM users WHERE created_at > NOW() - INTERVAL '7 days'`
    );

    res.json({
      totalUsers:     Number(totalUsers.count),
      premiumStripe:  Number((premiumStripe.rows[0] as any).c),
      premiumPaypal:  Number((premiumPaypal.rows[0] as any).c),
      cryptoTotal:    Number(cryptoTotal.count),
      cryptoPaid:     Number((cryptoPaid.rows[0] as any).c),
      cryptoPending:  Number((cryptoPending.rows[0] as any).c),
      guilds:         Number(guildsCount.count),
      newUsersWeek:   Number((recentUsers.rows[0] as any).c),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/users ──────────────────────────────────────────────────────

router.get('/users', async (req, res) => {
  try {
    const page  = Math.max(1, Number(req.query.page)  || 1);
    const limit = Math.min(50, Number(req.query.limit) || 20);
    const search = (req.query.search as string) ?? '';
    const offset = (page - 1) * limit;

    const rows = await db.execute(
      sql`
        SELECT
          u.id,
          u.email,
          u.created_at,
          u.stripe_subscription_id,
          u.paypal_subscription_id,
          u.crypto_payment_id,
          cp.status AS crypto_status,
          cp.coin   AS crypto_coin,
          cp.amount_usd AS crypto_amount_usd,
          CASE
            WHEN u.stripe_subscription_id IS NOT NULL THEN 'stripe'
            WHEN u.paypal_subscription_id IS NOT NULL THEN 'paypal'
            WHEN cp.status = 'paid'                   THEN 'crypto'
            ELSE NULL
          END AS provider,
          CASE
            WHEN u.stripe_subscription_id IS NOT NULL THEN true
            WHEN u.paypal_subscription_id IS NOT NULL THEN true
            WHEN cp.status = 'paid'                   THEN true
            ELSE false
          END AS is_premium
        FROM users u
        LEFT JOIN crypto_payments cp ON cp.id = u.crypto_payment_id
        WHERE (${search} = '' OR u.id ILIKE ${'%' + search + '%'} OR u.email ILIKE ${'%' + search + '%'})
        ORDER BY u.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `
    );

    const [totalRow] = await db.execute(
      sql`SELECT COUNT(*) as c FROM users u
          WHERE (${search} = '' OR u.id ILIKE ${'%' + search + '%'} OR u.email ILIKE ${'%' + search + '%'})`
    );

    res.json({
      users: rows.rows,
      total: Number((totalRow.rows[0] as any).c),
      page,
      limit,
      pages: Math.ceil(Number((totalRow.rows[0] as any).c) / limit),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── PATCH /api/admin/users/:id/subscription ───────────────────────────────────

router.patch('/users/:id/subscription', async (req, res) => {
  try {
    const { id } = req.params;
    const { action } = req.body as { action: 'grant' | 'revoke' };

    if (action === 'grant') {
      // Insert a manual crypto payment marked as paid
      const [existing] = await db.select().from(usersTable).where(eq(usersTable.id, id));
      if (!existing) return res.status(404).json({ error: 'User not found' });

      const [pay] = await db.insert(cryptoPaymentsTable).values({
        userId:      id,
        planId:      'premium',
        coin:        'manual',
        amountUsd:   '0',
        amountCrypto:'0',
        address:     'ADMIN_GRANT',
        status:      'paid',
        expiresAt:   new Date('2099-01-01'),
      }).returning();

      await db.update(usersTable).set({ cryptoPaymentId: pay.id }).where(eq(usersTable.id, id));

      return res.json({ success: true, message: 'Premium granted' });
    }

    if (action === 'revoke') {
      await db.update(usersTable).set({
        stripeSubscriptionId: null,
        paypalSubscriptionId: null,
        cryptoPaymentId:      null,
      }).where(eq(usersTable.id, id));

      return res.json({ success: true, message: 'Subscription revoked' });
    }

    res.status(400).json({ error: 'Invalid action. Use grant or revoke.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/logs ───────────────────────────────────────────────────────

router.get('/logs', async (req, res) => {
  try {
    const page  = Math.max(1, Number(req.query.page)  || 1);
    const limit = Math.min(100, Number(req.query.limit) || 30);
    const offset = (page - 1) * limit;
    const type  = (req.query.type as string) ?? 'all';

    let rows;
    if (type === 'crypto') {
      rows = await db.execute(sql`
        SELECT cp.*, u.email
        FROM crypto_payments cp
        LEFT JOIN users u ON u.id = cp.user_id
        ORDER BY cp.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);
    } else {
      rows = await db.execute(sql`
        SELECT cp.*, u.email
        FROM crypto_payments cp
        LEFT JOIN users u ON u.id = cp.user_id
        ORDER BY cp.created_at DESC
        LIMIT ${limit} OFFSET ${offset}
      `);
    }

    const [totalRow] = await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments`);

    res.json({
      logs:  rows.rows,
      total: Number((totalRow.rows[0] as any).c),
      page,
      pages: Math.ceil(Number((totalRow.rows[0] as any).c) / limit),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/db/tables ──────────────────────────────────────────────────

router.get('/db/tables', async (_req, res) => {
  try {
    const result = await db.execute(sql`
      SELECT table_name, table_schema
      FROM information_schema.tables
      WHERE table_schema NOT IN ('pg_catalog','information_schema','stripe')
        AND table_type = 'BASE TABLE'
      ORDER BY table_schema, table_name
    `);
    res.json({ tables: result.rows });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/db/tables/:table ──────────────────────────────────────────

router.get('/db/tables/:table', async (req, res) => {
  try {
    const { table } = req.params;
    const page  = Math.max(1, Number(req.query.page)  || 1);
    const limit = Math.min(100, Number(req.query.limit) || 25);
    const offset = (page - 1) * limit;

    if (!/^[a-z_][a-z0-9_]*$/i.test(table)) {
      return res.status(400).json({ error: 'Invalid table name' });
    }

    const cols = await db.execute(sql`
      SELECT column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_name = ${table} AND table_schema = 'public'
      ORDER BY ordinal_position
    `);

    const rows = await db.execute(
      sql.raw(`SELECT * FROM "${table}" LIMIT ${limit} OFFSET ${offset}`)
    );

    const [totalRow] = await db.execute(
      sql.raw(`SELECT COUNT(*) as c FROM "${table}"`)
    );

    res.json({
      columns: cols.rows,
      rows:    rows.rows,
      total:   Number((totalRow.rows[0] as any).c),
      page,
      pages:   Math.ceil(Number((totalRow.rows[0] as any).c) / limit),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/settings ───────────────────────────────────────────────────

router.get('/settings', (_req, res) => {
  res.json({
    ADMIN_USER_IDS:      process.env.ADMIN_USER_IDS ?? '',
    CRYPTO_BTC_ADDRESS:  process.env.CRYPTO_BTC_ADDRESS  ? '••••••' + process.env.CRYPTO_BTC_ADDRESS.slice(-6)  : '',
    CRYPTO_LTC_ADDRESS:  process.env.CRYPTO_LTC_ADDRESS  ? '••••••' + process.env.CRYPTO_LTC_ADDRESS.slice(-6)  : '',
    CRYPTO_USDT_ADDRESS: process.env.CRYPTO_USDT_ADDRESS ? '••••••' + process.env.CRYPTO_USDT_ADDRESS.slice(-6) : '',
    PAYPAL_SANDBOX:      process.env.PAYPAL_SANDBOX ?? 'false',
    NODE_ENV:            process.env.NODE_ENV ?? 'development',
    cryptoConfigured:    {
      btc:  !!process.env.CRYPTO_BTC_ADDRESS,
      ltc:  !!process.env.CRYPTO_LTC_ADDRESS,
      usdt: !!process.env.CRYPTO_USDT_ADDRESS,
    },
  });
});

export default router;
