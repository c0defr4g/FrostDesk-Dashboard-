import { Router } from 'express';
import { db, usersTable, cryptoPaymentsTable, guildSettingsTable } from '@workspace/db';
import { sql, count } from 'drizzle-orm';
import { timingSafeEqual } from 'crypto';
import { sendBlacklistDM, sendUnblacklistDM } from '../lib/discord-bot.js';

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function safeCompare(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ba.length !== bb.length) { timingSafeEqual(ba, ba); return false; }
    return timingSafeEqual(ba, bb);
  } catch { return false; }
}

function requireAdmin(req: any, res: any, next: any) {
  if (req.session?.adminLoggedIn) return next();
  return res.status(401).json({ error: 'Admin authentication required' });
}

// ── DB helpers ─────────────────────────────────────────────────────────────────

async function getSetting(key: string): Promise<string | null> {
  const r = await db.execute(sql`SELECT value FROM panel_settings WHERE key = ${key}`);
  return (r.rows[0] as any)?.value ?? null;
}

async function setSetting(key: string, value: string) {
  await db.execute(sql`
    INSERT INTO panel_settings (key, value, updated_at)
    VALUES (${key}, ${value}, NOW())
    ON CONFLICT (key) DO UPDATE SET value = ${value}, updated_at = NOW()
  `);
}

// ── POST /api/admin/login ─────────────────────────────────────────────────────

router.post('/login', (req: any, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  const configEmail    = process.env.ADMIN_EMAIL    ?? '';
  const configPassword = process.env.ADMIN_PASSWORD ?? '';

  if (!configEmail || !configPassword)
    return res.status(503).json({ error: 'Admin credentials not configured. Set ADMIN_EMAIL and ADMIN_PASSWORD secrets.' });
  if (!email || !password)
    return res.status(400).json({ error: 'Email and password are required.' });

  const emailOk = safeCompare(email.trim().toLowerCase(), configEmail.trim().toLowerCase());
  const passOk  = safeCompare(password, configPassword);
  if (!emailOk || !passOk)
    return res.status(401).json({ error: 'Invalid email or password.' });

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
  res.json({ authenticated: !!req.session?.adminLoggedIn, email: req.session?.adminEmail ?? null });
});

// ── All routes below require admin auth ───────────────────────────────────────

router.use(requireAdmin);

// ── GET /api/admin/stats ──────────────────────────────────────────────────────

router.get('/stats', async (_req, res) => {
  try {
    const [totalUsers]  = await db.select({ count: count() }).from(usersTable);
    const premiumStripe = await db.execute(sql`SELECT COUNT(*) as c FROM users WHERE stripe_subscription_id IS NOT NULL`);
    const premiumPaypal = await db.execute(sql`SELECT COUNT(*) as c FROM users WHERE paypal_subscription_id IS NOT NULL`);
    const [cryptoTotal] = await db.select({ count: count() }).from(cryptoPaymentsTable);
    const cryptoPaid    = await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments WHERE status = 'paid'`);
    const cryptoPending = await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments WHERE status = 'pending'`);
    const [guildsCount] = await db.select({ count: count() }).from(guildSettingsTable);
    const recentUsers   = await db.execute(sql`SELECT COUNT(*) as c FROM users WHERE created_at > NOW() - INTERVAL '7 days'`);
    const blacklisted   = await db.execute(sql`SELECT COUNT(*) as c FROM users WHERE blacklisted = true`);
    const todayVisits   = await db.execute(sql`SELECT COALESCE(SUM(count),0) as c FROM site_visits WHERE date = CURRENT_DATE`);
    const weekVisits    = await db.execute(sql`SELECT COALESCE(SUM(count),0) as c FROM site_visits WHERE date >= CURRENT_DATE - INTERVAL '7 days'`);
    const totalVisits   = await db.execute(sql`SELECT COALESCE(SUM(count),0) as c FROM site_visits`);
    const visitsChart   = await db.execute(sql`
      SELECT date::text, count FROM site_visits
      WHERE date >= CURRENT_DATE - INTERVAL '13 days'
      ORDER BY date ASC
    `);

    res.json({
      totalUsers:    Number(totalUsers.count),
      premiumStripe: Number((premiumStripe.rows[0] as any).c),
      premiumPaypal: Number((premiumPaypal.rows[0] as any).c),
      cryptoTotal:   Number(cryptoTotal.count),
      cryptoPaid:    Number((cryptoPaid.rows[0] as any).c),
      cryptoPending: Number((cryptoPending.rows[0] as any).c),
      guilds:        Number(guildsCount.count),
      newUsersWeek:  Number((recentUsers.rows[0] as any).c),
      blacklisted:   Number((blacklisted.rows[0] as any).c),
      todayVisits:   Number((todayVisits.rows[0] as any).c),
      weekVisits:    Number((weekVisits.rows[0] as any).c),
      totalVisits:   Number((totalVisits.rows[0] as any).c),
      visitsChart:   visitsChart.rows,
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/admin/users ──────────────────────────────────────────────────────

router.get('/users', async (req, res) => {
  try {
    const page      = Math.max(1, Number(req.query.page)   || 1);
    const limit     = Math.min(50, Number(req.query.limit)  || 20);
    const search    = (req.query.search as string)           ?? '';
    const filter    = (req.query.filter as string)           ?? 'all';
    const offset    = (page - 1) * limit;

    const safeSearch = search.replace(/'/g, "''").slice(0, 100);

    const filterClause = filter === 'blacklisted'
      ? `AND u.blacklisted = true`
      : filter === 'premium'
      ? `AND (u.stripe_subscription_id IS NOT NULL OR u.paypal_subscription_id IS NOT NULL OR cp.status = 'paid')`
      : '';

    const searchClause = safeSearch
      ? `AND (u.id ILIKE '%${safeSearch}%' OR u.email ILIKE '%${safeSearch}%')`
      : '';

    const rows = await db.execute(sql.raw(`
      SELECT
        u.id, u.email, u.created_at, u.blacklisted, u.blacklist_reason, u.blacklist_expires_at,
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
      WHERE 1=1 ${searchClause} ${filterClause}
      ORDER BY u.created_at DESC
      LIMIT ${limit} OFFSET ${offset}
    `));

    const totalRes = await db.execute(sql.raw(`
      SELECT COUNT(*) AS c FROM users u
      LEFT JOIN crypto_payments cp ON cp.id = u.crypto_payment_id
      WHERE 1=1 ${searchClause} ${filterClause}
    `));
    const total = Number((totalRes.rows[0] as any)?.c ?? 0);

    res.json({ users: rows.rows, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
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
        userId: id, planId: 'premium', coin: 'manual',
        amountUsd: '0', amountCrypto: '0', address: 'ADMIN_GRANT',
        status: 'paid', expiresAt: new Date('2099-01-01'),
      }).returning();
      await db.execute(sql`UPDATE users SET crypto_payment_id = ${pay.id} WHERE id = ${id}`);
      return res.json({ success: true, message: 'Premium granted' });
    }

    if (action === 'revoke') {
      await db.execute(sql`UPDATE users SET stripe_subscription_id = NULL, paypal_subscription_id = NULL, crypto_payment_id = NULL WHERE id = ${id}`);
      return res.json({ success: true, message: 'Subscription revoked' });
    }

    res.status(400).json({ error: 'Invalid action.' });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── Helpers ────────────────────────────────────────────────────────────────────

function getDashboardUrl(): string {
  const domain = process.env.REPLIT_DOMAINS?.split(',')[0]
    ?? process.env.REPLIT_DEV_DOMAIN
    ?? 'localhost';
  return `https://${domain}`;
}

function parseDuration(duration: string): Date | null {
  if (!duration || duration === 'permanent') return null;
  const now = Date.now();
  const map: Record<string, number> = {
    '1h':  1  * 3600 * 1000,
    '6h':  6  * 3600 * 1000,
    '12h': 12 * 3600 * 1000,
    '1d':  1  * 86400 * 1000,
    '3d':  3  * 86400 * 1000,
    '7d':  7  * 86400 * 1000,
    '30d': 30 * 86400 * 1000,
  };
  if (!map[duration]) return null;
  return new Date(now + map[duration]);
}

// ── PATCH /api/admin/users/:id/blacklist ──────────────────────────────────────

router.patch('/users/:id/blacklist', async (req, res) => {
  try {
    const { id } = req.params;
    const { blacklisted, reason, duration } = req.body as {
      blacklisted: boolean; reason?: string; duration?: string;
    };

    const expiresAt = blacklisted ? parseDuration(duration ?? 'permanent') : null;

    await db.execute(sql`
      UPDATE users
      SET blacklisted = ${blacklisted},
          blacklist_reason = ${reason ?? null},
          blacklist_expires_at = ${expiresAt}
      WHERE id = ${id}
    `);

    const [user] = await db.select().from(usersTable).where(sql`id = ${id}`);
    if (!user) return res.status(404).json({ error: 'User not found' });

    // Send DM via bot
    const url = getDashboardUrl();
    if (blacklisted) {
      sendBlacklistDM(id, reason ?? null, expiresAt, url).catch(() => {});
    } else {
      sendUnblacklistDM(id, url).catch(() => {});
    }

    res.json({ success: true, message: blacklisted ? 'User blacklisted' : 'User removed from blacklist' });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/admin/blacklist/add — add user by Discord ID ────────────────────

router.post('/blacklist/add', async (req, res) => {
  try {
    const { userId, reason, duration } = req.body as {
      userId: string; reason?: string; duration?: string;
    };

    if (!userId || !/^\d{17,20}$/.test(userId.trim())) {
      return res.status(400).json({ error: 'Invalid Discord User ID (must be 17-20 digits)' });
    }

    const uid       = userId.trim();
    const expiresAt = parseDuration(duration ?? 'permanent');

    // Upsert user row (create if not exists)
    await db.execute(sql`
      INSERT INTO users (id, blacklisted, blacklist_reason, blacklist_expires_at, created_at)
      VALUES (${uid}, true, ${reason ?? null}, ${expiresAt}, NOW())
      ON CONFLICT (id) DO UPDATE SET
        blacklisted          = true,
        blacklist_reason     = ${reason ?? null},
        blacklist_expires_at = ${expiresAt}
    `);

    // Send DM
    const url = getDashboardUrl();
    sendBlacklistDM(uid, reason ?? null, expiresAt, url).catch(() => {});

    res.json({ success: true, message: `User ${uid} blacklisted`, expiresAt });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/admin/blacklist/remove — remove blacklist by Discord ID ─────────

router.post('/blacklist/remove', async (req, res) => {
  try {
    const { userId } = req.body as { userId: string };

    if (!userId || !/^\d{17,20}$/.test(userId.trim())) {
      return res.status(400).json({ error: 'Invalid Discord User ID (must be 17-20 digits)' });
    }

    const uid = userId.trim();

    const result = await db.execute(sql`
      UPDATE users
      SET blacklisted = false, blacklist_reason = null, blacklist_expires_at = null
      WHERE id = ${uid}
      RETURNING id
    `);

    if (!result.rows.length) {
      return res.status(404).json({ error: `User ${uid} not found in database` });
    }

    const url = getDashboardUrl();
    sendUnblacklistDM(uid, url).catch(() => {});

    res.json({ success: true, message: `Blacklist removed for user ${uid}` });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/admin/logs ───────────────────────────────────────────────────────

router.get('/logs', async (req, res) => {
  try {
    const page   = Math.max(1, Number(req.query.page)  || 1);
    const limit  = Math.min(100, Number(req.query.limit) || 30);
    const offset = (page - 1) * limit;

    const rows = await db.execute(sql`
      SELECT cp.*, u.email FROM crypto_payments cp
      LEFT JOIN users u ON u.id = cp.user_id
      ORDER BY cp.created_at DESC LIMIT ${limit} OFFSET ${offset}
    `);
    const totalRes = await db.execute(sql`SELECT COUNT(*) as c FROM crypto_payments`);
    const total = Number((totalRes.rows[0] as any)?.c ?? 0);

    res.json({ logs: rows.rows, total, page, pages: Math.ceil(total / limit) });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/admin/db/tables ──────────────────────────────────────────────────

router.get('/db/tables', async (_req, res) => {
  try {
    const result = await db.execute(sql`
      SELECT table_name, table_schema FROM information_schema.tables
      WHERE table_schema NOT IN ('pg_catalog','information_schema','stripe')
        AND table_type = 'BASE TABLE'
      ORDER BY table_schema, table_name
    `);
    res.json({ tables: result.rows });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/admin/db/tables/:table ──────────────────────────────────────────

router.get('/db/tables/:table', async (req, res) => {
  try {
    const { table } = req.params;
    const page   = Math.max(1, Number(req.query.page)   || 1);
    const limit  = Math.min(100, Number(req.query.limit) || 25);
    const offset = (page - 1) * limit;

    if (!/^[a-z_][a-z0-9_]*$/i.test(table))
      return res.status(400).json({ error: 'Invalid table name' });

    const cols    = await db.execute(sql`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = ${table} AND table_schema = 'public' ORDER BY ordinal_position`);
    const rows    = await db.execute(sql.raw(`SELECT * FROM "${table}" LIMIT ${limit} OFFSET ${offset}`));
    const totResult = await db.execute(sql.raw(`SELECT COUNT(*) as c FROM "${table}"`));
    const total   = Number((totResult.rows[0] as any)?.c ?? 0);

    res.json({ columns: cols.rows, rows: rows.rows, total, page, pages: Math.ceil(total / limit) });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/admin/settings ───────────────────────────────────────────────────

router.get('/settings', async (_req, res) => {
  try {
    const [btc, ltc, usdt, paypalSandbox, paypalClientId, paypalPlanId] = await Promise.all([
      getSetting('CRYPTO_BTC_ADDRESS'),
      getSetting('CRYPTO_LTC_ADDRESS'),
      getSetting('CRYPTO_USDT_ADDRESS'),
      getSetting('PAYPAL_SANDBOX'),
      getSetting('PAYPAL_CLIENT_ID'),
      getSetting('PAYPAL_PLAN_ID'),
    ]);

    res.json({
      ADMIN_EMAIL:         process.env.ADMIN_EMAIL    ? '••••' + process.env.ADMIN_EMAIL.slice(-6)    : '',
      ADMIN_PASSWORD:      process.env.ADMIN_PASSWORD ? '••••••••' : '',
      CRYPTO_BTC_ADDRESS:  btc  ?? process.env.CRYPTO_BTC_ADDRESS  ?? '',
      CRYPTO_LTC_ADDRESS:  ltc  ?? process.env.CRYPTO_LTC_ADDRESS  ?? '',
      CRYPTO_USDT_ADDRESS: usdt ?? process.env.CRYPTO_USDT_ADDRESS ?? '',
      PAYPAL_SANDBOX:      paypalSandbox ?? process.env.PAYPAL_SANDBOX ?? 'false',
      PAYPAL_CLIENT_ID:    paypalClientId ?? '',
      PAYPAL_PLAN_ID:      paypalPlanId  ?? '',
      NODE_ENV:            process.env.NODE_ENV ?? 'development',
      cryptoConfigured: {
        btc:  !!(btc  ?? process.env.CRYPTO_BTC_ADDRESS),
        ltc:  !!(ltc  ?? process.env.CRYPTO_LTC_ADDRESS),
        usdt: !!(usdt ?? process.env.CRYPTO_USDT_ADDRESS),
      },
    });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── PUT /api/admin/settings ───────────────────────────────────────────────────

router.put('/settings', async (req, res) => {
  try {
    const allowed = ['CRYPTO_BTC_ADDRESS','CRYPTO_LTC_ADDRESS','CRYPTO_USDT_ADDRESS','PAYPAL_SANDBOX','PAYPAL_CLIENT_ID','PAYPAL_PLAN_ID'];
    const updates = req.body as Record<string, string>;

    for (const [key, value] of Object.entries(updates)) {
      if (!allowed.includes(key)) continue;
      await setSetting(key, String(value).trim());
    }

    res.json({ ok: true, message: 'Settings saved' });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── GET /api/admin/coupons ────────────────────────────────────────────────────

router.get('/coupons', requireAdmin, async (_req, res) => {
  try {
    const rows = await db.execute(sql`
      SELECT c.*, COALESCE(r.cnt, 0)::int AS used_count
      FROM coupon_codes c
      LEFT JOIN (SELECT code, COUNT(*) AS cnt FROM coupon_redemptions GROUP BY code) r
        ON r.code = c.code
      ORDER BY c.created_at DESC
    `);
    res.json({ coupons: rows.rows });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/admin/coupons ───────────────────────────────────────────────────

router.post('/coupons', requireAdmin, async (req, res) => {
  try {
    const { code, description, maxUses, expiresAt, discountPercent } = req.body as {
      code: string; description?: string; maxUses?: number | null; expiresAt?: string | null; discountPercent?: number;
    };

    if (!code || !/^[A-Z0-9_-]{3,32}$/i.test(code.trim())) {
      return res.status(400).json({ error: 'Code must be 3–32 alphanumeric characters (letters, numbers, _ -)' });
    }

    const discount = (discountPercent !== undefined && discountPercent !== null)
      ? Math.max(1, Math.min(100, Number(discountPercent)))
      : 100;

    const expiry = expiresAt ? new Date(expiresAt) : null;

    await db.execute(sql`
      INSERT INTO coupon_codes (code, description, max_uses, expires_at, discount_percent)
      VALUES (${code.trim().toUpperCase()}, ${description ?? null}, ${maxUses ?? null}, ${expiry}, ${discount})
    `);

    res.json({ success: true, message: `Coupon "${code.trim().toUpperCase()}" created` });
  } catch (err: any) {
    if (err.message?.includes('duplicate') || err.message?.includes('unique')) {
      return res.status(409).json({ error: 'A coupon with this code already exists' });
    }
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/admin/coupons/:code ──────────────────────────────────────────

router.delete('/coupons/:code', requireAdmin, async (req, res) => {
  try {
    const code = req.params.code.toUpperCase();
    await db.execute(sql`DELETE FROM coupon_codes WHERE code = ${code}`);
    res.json({ success: true, message: `Coupon "${code}" deleted` });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── PATCH /api/admin/coupons/:code/toggle ─────────────────────────────────────

router.patch('/coupons/:code/toggle', requireAdmin, async (req, res) => {
  try {
    const code = req.params.code.toUpperCase();
    await db.execute(sql`UPDATE coupon_codes SET active = NOT active WHERE code = ${code}`);
    const row = await db.execute(sql`SELECT active FROM coupon_codes WHERE code = ${code}`);
    const active = (row.rows[0] as any)?.active;
    res.json({ success: true, active, message: active ? 'Coupon enabled' : 'Coupon disabled' });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

// ── POST /api/admin/premium/grant ─────────────────────────────────────────────

router.post('/premium/grant', requireAdmin, async (req, res) => {
  try {
    const { userId } = req.body as { userId: string };

    if (!userId || !/^\d{17,20}$/.test(userId.trim())) {
      return res.status(400).json({ error: 'Invalid Discord User ID (must be 17-20 digits)' });
    }

    const uid = userId.trim();

    // Upsert user
    await db.execute(sql`
      INSERT INTO users (id, created_at) VALUES (${uid}, NOW())
      ON CONFLICT (id) DO NOTHING
    `);

    const [pay] = await db.insert(cryptoPaymentsTable).values({
      userId: uid, planId: 'premium', coin: 'manual',
      amountUsd: '0', amountCrypto: '0', address: 'ADMIN_GRANT',
      status: 'paid', expiresAt: new Date('2099-01-01'),
    }).returning();

    await db.execute(sql`UPDATE users SET crypto_payment_id = ${pay.id} WHERE id = ${uid}`);

    // Send DM
    const { sendPremiumGrantDM } = await import('../lib/discord-bot.js');
    const url = getDashboardUrl();
    sendPremiumGrantDM(uid, url).catch(() => {});

    res.json({ success: true, message: `Premium granted to ${uid}` });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
