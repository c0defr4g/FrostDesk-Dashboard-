import { Router } from 'express';
import { db, cryptoPaymentsTable } from '@workspace/db';
import { eq, sql } from 'drizzle-orm';
import { storage } from '../storage.js';
import {
  usdToCrypto,
  getNetwork,
  getCryptoPrices,
  type CoinType,
} from '../lib/crypto.js';

const router = Router();

const PLAN_PRICE_USD = 0.10;
const EXPIRY_MINUTES = 30;

// ── DB-backed address resolver ─────────────────────────────────────────────────
async function resolveAddress(coin: CoinType): Promise<string> {
  const keyMap: Record<CoinType, string> = {
    btc:  'CRYPTO_BTC_ADDRESS',
    ltc:  'CRYPTO_LTC_ADDRESS',
    usdt: 'CRYPTO_USDT_ADDRESS',
  };
  const key = keyMap[coin];

  // Try panel_settings DB first
  try {
    const r = await db.execute(sql`SELECT value FROM panel_settings WHERE key = ${key}`);
    const v = (r.rows[0] as any)?.value;
    if (v && v.trim()) return v.trim();
  } catch {}

  // Fall back to env var
  const env = process.env[key];
  if (env && env.trim()) return env.trim();

  throw new Error(`Wallet address for ${coin.toUpperCase()} not configured`);
}

async function isCoinConfigured(coin: CoinType): Promise<boolean> {
  try { await resolveAddress(coin); return true; } catch { return false; }
}

// ── GET /api/crypto/config — returns which coins are configured ────────────────
router.get('/config', async (_req, res) => {
  const [btc, ltc, usdt] = await Promise.all([
    isCoinConfigured('btc'),
    isCoinConfigured('ltc'),
    isCoinConfigured('usdt'),
  ]);
  res.json({ btc, ltc, usdt });
});

// ── POST /api/crypto/create-payment ───────────────────────────────────────────
router.post('/create-payment', async (req: any, res) => {
  const sessionUser = req.session?.user;
  if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });

  const { coin, planId } = req.body as { coin?: string; planId?: string };
  if (!coin || !['btc', 'ltc', 'usdt'].includes(coin)) {
    return res.status(400).json({ error: 'Invalid coin. Must be btc, ltc, or usdt.' });
  }

  const c = coin as CoinType;

  let address: string;
  try {
    address = await resolveAddress(c);
  } catch (err: any) {
    return res.status(503).json({ error: err.message });
  }

  let amountCrypto: string;
  try {
    amountCrypto = await usdToCrypto(PLAN_PRICE_USD, c);
  } catch (err: any) {
    return res.status(503).json({ error: `Price fetch failed: ${err.message}` });
  }

  const expiresAt = new Date(Date.now() + EXPIRY_MINUTES * 60 * 1000);

  // Cancel any pending payments for this user
  await db
    .update(cryptoPaymentsTable)
    .set({ status: 'expired' })
    .where(eq(cryptoPaymentsTable.userId, sessionUser.id));

  const [payment] = await db.insert(cryptoPaymentsTable).values({
    userId:       sessionUser.id,
    planId:       planId ?? 'premium',
    coin:         c,
    amountUsd:    String(PLAN_PRICE_USD),
    amountCrypto,
    address,
    status:       'pending',
    expiresAt,
  }).returning();

  res.json({
    paymentId:    payment.id,
    address,
    amountCrypto,
    coin:         c,
    network:      getNetwork(c),
    expiresAt:    expiresAt.toISOString(),
  });
});

// ── GET /api/crypto/payment/:id — poll payment status ─────────────────────────
router.get('/payment/:id', async (req: any, res) => {
  const sessionUser = req.session?.user;
  if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });

  const [payment] = await db
    .select()
    .from(cryptoPaymentsTable)
    .where(eq(cryptoPaymentsTable.id, req.params.id));

  if (!payment || payment.userId !== sessionUser.id) {
    return res.status(404).json({ error: 'Payment not found' });
  }

  if (payment.status === 'pending' && new Date() > payment.expiresAt) {
    await db
      .update(cryptoPaymentsTable)
      .set({ status: 'expired' })
      .where(eq(cryptoPaymentsTable.id, payment.id));
    return res.json({ status: 'expired' });
  }

  res.json({
    status:       payment.status,
    txHash:       payment.txHash,
    amountCrypto: payment.amountCrypto,
    coin:         payment.coin,
    address:      payment.address,
    expiresAt:    payment.expiresAt,
  });
});

// ── GET /api/crypto/prices — current crypto prices ────────────────────────────
router.get('/prices', async (_req, res) => {
  try {
    const prices = await getCryptoPrices();
    res.json(prices);
  } catch (err: any) {
    res.status(503).json({ error: 'Could not fetch prices' });
  }
});

export default router;
