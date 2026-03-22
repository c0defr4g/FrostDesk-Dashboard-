/**
 * Background poller — checks pending crypto payments every 60 seconds
 * against blockchain APIs and activates Premium on confirmation.
 */
import { db, cryptoPaymentsTable } from '@workspace/db';
import { eq, and, lt } from 'drizzle-orm';
import { storage } from './storage.js';
import { checkPaymentReceived, type CoinType } from './lib/crypto.js';
import { logger } from './lib/logger.js';

async function pollOnce() {
  const now = new Date();

  // 1. Expire old pending payments
  await db
    .update(cryptoPaymentsTable)
    .set({ status: 'expired' })
    .where(
      and(
        eq(cryptoPaymentsTable.status, 'pending'),
        lt(cryptoPaymentsTable.expiresAt, now)
      )
    );

  // 2. Fetch all still-pending payments
  const pending = await db
    .select()
    .from(cryptoPaymentsTable)
    .where(eq(cryptoPaymentsTable.status, 'pending'));

  for (const payment of pending) {
    try {
      const { received, txHash } = await checkPaymentReceived(
        payment.coin as CoinType,
        payment.address,
        payment.amountCrypto,
        payment.createdAt
      );

      if (!received) continue;

      // Mark as paid
      await db
        .update(cryptoPaymentsTable)
        .set({ status: 'paid', txHash: txHash ?? null })
        .where(eq(cryptoPaymentsTable.id, payment.id));

      // Activate Premium for the user
      await storage.upsertUser(payment.userId);
      await storage.updateUserCryptoPayment(payment.userId, payment.id);

      logger.info({ paymentId: payment.id, userId: payment.userId, coin: payment.coin, txHash },
        'Crypto payment confirmed — Premium activated');
    } catch (err) {
      logger.warn({ err, paymentId: payment.id }, 'Error checking crypto payment');
    }
  }
}

export function startCryptoPoller(intervalMs = 60_000) {
  logger.info('Crypto payment poller started');
  setInterval(() => {
    pollOnce().catch(err => logger.error({ err }, 'Crypto poller error'));
  }, intervalMs);
  // Run immediately on start
  pollOnce().catch(err => logger.error({ err }, 'Crypto poller initial run error'));
}
