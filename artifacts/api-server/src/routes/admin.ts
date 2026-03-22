import { Router } from 'express';
import { db, usersTable, cryptoPaymentsTable, guildSettingsTable } from '@workspace/db';
import { sql, count } from 'drizzle-orm';
import { timingSafeEqual } from 'crypto';

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function safeCompare(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ba.length !== bb.length) {
      timingSafeEqual(ba, ba); // keep timing consistent
      return false;
    }
    return timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

function requireAdmin(req: any, res: any, next: any) {
  if (req.session?.adminLoggedIn) return next();
  return res.status(401).json({ error: 'Admin authentication required' });
}

// ── POST /api/admin/login ─────────────────────────────────────────────────────

router.post('/login', (req: any, res) => {
  const { email, password } = req.body as { email?: string; password?: string };

  const configEmail    = process.env.ADMIN_EMAIL    ?? '';
  const configPassword = process.env.ADMIN_PASSWORD ?? '';

  if (!configEmail || !configPassword) {
    return res.status(503).json({ error: 'Admin credentials not configured. Set ADMIN_EMAIL and ADMIN_PASSWORD secrets.' });
  }

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required.' });
  }

  const emailOk = safeCompare(email.trim().toLowerCase(), configEmail.trim().toLowerCase());
  const passOk  = safeCompare(password, configPassword);

  if (!emailOk || !passOk) {
    return res.status(401).json({ error: 'Invalid email or password.' });
  }

  req.session.adminLoggedIn = true;
  req.session.adminEmail    = email.trim().toLowerCase();
  res.json({ ok: true });
});

// ── POST /api/admin/logout ────────────────────────────────────────────────────

router.post('/logout', (req: any, res) => {
  req.session.adminLoggedIn = false;
  req.session.adminEmail    = undefined;
  res.json({ ok: true });
});

// ── GET /api/admin/auth-check ─────────────────────────────────────────────────

router.get('/auth-check', (req: any, res) => {
  res.json({
    authenticated: !!req.session?.adminLoggedIn,
    email: req.session?.adminEmail ?? null,
  });
});

// ── All routes below require admin auth ───────────────────────────────────────

router.use(requireAdmin);

// ── GET /api/admin/stats ──────────────────────────────────────────────────────

router.get('/stats', async (_req, res) => {
  try {
    const [totalUsers] = await db.select({ count: count() }).from(usersTable);

    const premiumStripe  = await db.execute(sql`SELECT COUNT(*) as c FROM users WHERE stripe_subscription_id IS NOT NULL`);
    const premiumPaypal  = await db.execute(sql`SELECT COUNT(*) as c FROM users WHERE paypal_subscription_id IS NOT NULL`);
    const [cryptoTotal]  = await db.select({ count: count() }).from(cryptoPaymentsTable);
    const cryptoPaid     = await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments WHERE status = 'paid'`);
    const cryptoPending  = await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments WHERE status = 'pending'`);
    const [guildsCount]  = await db.select({ count: count() }).from(guildSettingsTable);
    const recentUsers    = await db.execute(sql`SELECT COUNT(*) as c FROM users WHERE created_at > NOW() - INTERVAL '7 days'`);

    res.json({
      totalUsers:    Number(totalUsers.count),
      premiumStripe: Number((premiumStripe.rows[0] as any).c),
      premiumPaypal: Number((premiumPaypal.rows[0] as any).c),
      cryptoTotal:   Number(cryptoTotal.count),
      cryptoPaid:    Number((cryptoPaid.rows[0] as any).c),
      cryptoPending: Number((cryptoPending.rows[0] as any).c),
      guilds:        Number(guildsCount.count),
      newUsersWeek:  Number((recentUsers.rows[0] as any).c),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/users ──────────────────────────────────────────────────────

router.get('/users', async (req, res) => {
  try {
    const page   = Math.max(1, Number(req.query.page)  || 1);
    const limit  = Math.min(50, Number(req.query.limit) || 20);
    const search = (req.query.search as string) ?? '';
    const offset = (page - 1) * limit;

    const rows = await db.execute(sql`
      SELECT
        u.id, u.email, u.created_at,
        u.stripe_subscription_id, u.paypal_subscription_id, u.crypto_payment_id,
        cp.status AS crypto_status, cp.coin AS crypto_coin,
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
    `);

    const [totalRow] = await db.execute(sql`
      SELECT COUNT(*) as c FROM users u
      WHERE (${search} = '' OR u.id ILIKE ${'%' + search + '%'} OR u.email ILIKE ${'%' + search + '%'})
    `);

    res.json({
      users: rows.rows,
      total: Number((totalRow.rows[0] as any).c),
      page, limit,
      pages: Math.ceil(Number((totalRow.rows[0] as any).c) / limit),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── PATCH /api/admin/users/:id/subscription ───────────────────────────────────

router.patch('/users/:id/subscription', async (req, res) => {
  try {
    const { id }     = req.params;
    const { action } = req.body as { action: 'grant' | 'revoke' };

    if (action === 'grant') {
      const [existing] = await db.select().from(usersTable).where(sql`id = ${id}`);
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

      await db.execute(sql`UPDATE users SET crypto_payment_id = ${pay.id} WHERE id = ${id}`);
      return res.json({ success: true, message: 'Premium granted' });
    }

    if (action === 'revoke') {
      await db.execute(sql`
        UPDATE users SET stripe_subscription_id = NULL, paypal_subscription_id = NULL, crypto_payment_id = NULL
        WHERE id = ${id}
      `);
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
    const page   = Math.max(1, Number(req.query.page)  || 1);
    const limit  = Math.min(100, Number(req.query.limit) || 30);
    const offset = (page - 1) * limit;

    const rows = await db.execute(sql`
      SELECT cp.*, u.email
      FROM crypto_payments cp
      LEFT JOIN users u ON u.id = cp.user_id
      ORDER BY cp.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `);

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
    const page   = Math.max(1, Number(req.query.page)  || 1);
    const limit  = Math.min(100, Number(req.query.limit) || 25);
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

    const rows     = await db.execute(sql.raw(`SELECT * FROM "${table}" LIMIT ${limit} OFFSET ${offset}`));
    const [totRow] = await db.execute(sql.raw(`SELECT COUNT(*) as c FROM "${table}"`));

    res.json({
      columns: cols.rows,
      rows:    rows.rows,
      total:   Number((totRow.rows[0] as any).c),
      page,
      pages:   Math.ceil(Number((totRow.rows[0] as any).c) / limit),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/admin/settings ───────────────────────────────────────────────────

router.get('/settings', (_req, res) => {
  const mask = (v?: string) => v ? '••••••' + v.slice(-4) : '';
  res.json({
    ADMIN_EMAIL:         process.env.ADMIN_EMAIL ? mask(process.env.ADMIN_EMAIL) : '',
    ADMIN_PASSWORD:      process.env.ADMIN_PASSWORD ? '••••••••' : '',
    CRYPTO_BTC_ADDRESS:  process.env.CRYPTO_BTC_ADDRESS  ? mask(process.env.CRYPTO_BTC_ADDRESS)  : '',
    CRYPTO_LTC_ADDRESS:  process.env.CRYPTO_LTC_ADDRESS  ? mask(process.env.CRYPTO_LTC_ADDRESS)  : '',
    CRYPTO_USDT_ADDRESS: process.env.CRYPTO_USDT_ADDRESS ? mask(process.env.CRYPTO_USDT_ADDRESS) : '',
    PAYPAL_SANDBOX:      process.env.PAYPAL_SANDBOX ?? 'false',
    NODE_ENV:            process.env.NODE_ENV ?? 'development',
    cryptoConfigured: {
      btc:  !!process.env.CRYPTO_BTC_ADDRESS,
      ltc:  !!process.env.CRYPTO_LTC_ADDRESS,
      usdt: !!process.env.CRYPTO_USDT_ADDRESS,
    },
  });
});

export default router;
