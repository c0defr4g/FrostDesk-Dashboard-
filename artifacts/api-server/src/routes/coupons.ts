import { Router } from 'express';
import { db, cryptoPaymentsTable } from '@workspace/db';
import { sql } from 'drizzle-orm';
import { sendCouponRedeemDM } from '../lib/discord-bot.js';

const router = Router();

function requireAuth(req: any, res: any, next: any) {
  if (req.session?.userId) return next();
  return res.status(401).json({ error: 'Not authenticated' });
}

function getDashboardUrl(): string {
  const domain = process.env.REPLIT_DOMAINS?.split(',')[0]
    ?? process.env.REPLIT_DEV_DOMAIN
    ?? 'localhost';
  return `https://${domain}`;
}

// ── POST /api/coupons/redeem ──────────────────────────────────────────────────

router.post('/redeem', requireAuth, async (req, res) => {
  try {
    const userId = req.session.userId as string;
    const code   = (req.body.code as string)?.trim().toUpperCase();

    if (!code) return res.status(400).json({ error: 'Coupon code is required' });

    // Load coupon
    const couponRes = await db.execute(sql`
      SELECT * FROM coupon_codes WHERE code = ${code}
    `);
    const coupon = couponRes.rows[0] as any;

    if (!coupon)         return res.status(404).json({ error: 'Coupon code not found' });
    if (!coupon.active)  return res.status(400).json({ error: 'This coupon is no longer active' });
    if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
      return res.status(400).json({ error: 'This coupon has expired' });
    }
    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
      return res.status(400).json({ error: 'This coupon has reached its maximum uses' });
    }

    // Check if user already redeemed this code
    const alreadyUsed = await db.execute(sql`
      SELECT id FROM coupon_redemptions WHERE code = ${code} AND user_id = ${userId}
    `);
    if (alreadyUsed.rows.length > 0) {
      return res.status(400).json({ error: 'You have already redeemed this coupon' });
    }

    // Check if user is already premium
    const userRes = await db.execute(sql`
      SELECT stripe_subscription_id, paypal_subscription_id, crypto_payment_id FROM users WHERE id = ${userId}
    `);
    const user = userRes.rows[0] as any;
    if (user) {
      const isPremium = user.stripe_subscription_id || user.paypal_subscription_id;
      if (isPremium) return res.status(400).json({ error: 'You already have an active premium subscription' });

      // Check crypto payment if exists
      if (user.crypto_payment_id) {
        const cpRes = await db.execute(sql`SELECT status FROM crypto_payments WHERE id = ${user.crypto_payment_id}`);
        const cp = cpRes.rows[0] as any;
        if (cp?.status === 'paid') return res.status(400).json({ error: 'You already have an active premium subscription' });
      }
    }

    // Grant premium via crypto_payment record (same as admin grant)
    const [pay] = await db.insert(cryptoPaymentsTable).values({
      userId, planId: 'premium', coin: 'coupon',
      amountUsd: '0', amountCrypto: '0', address: `COUPON:${code}`,
      status: 'paid', expiresAt: new Date('2099-01-01'),
    }).returning();

    await db.execute(sql`UPDATE users SET crypto_payment_id = ${pay.id} WHERE id = ${userId}`);

    // Record redemption + increment counter
    await db.execute(sql`
      INSERT INTO coupon_redemptions (code, user_id) VALUES (${code}, ${userId})
    `);
    await db.execute(sql`
      UPDATE coupon_codes SET used_count = used_count + 1 WHERE code = ${code}
    `);

    // Send DM
    const url = getDashboardUrl();
    sendCouponRedeemDM(userId, code, url).catch(() => {});

    res.json({ success: true, message: `Coupon "${code}" redeemed! Premium activated.` });
  } catch (err: any) { res.status(500).json({ error: err.message }); }
});

export default router;
