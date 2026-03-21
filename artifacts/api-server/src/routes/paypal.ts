import { Router, type IRouter } from 'express';
import { paypalRequest, isPayPalConfigured } from '../lib/paypal.js';
import { storage } from '../storage.js';

const router: IRouter = Router();

router.get('/config', (_req, res) => {
  res.json({
    clientId: process.env.PAYPAL_CLIENT_ID || null,
    planId:   process.env.PAYPAL_PLAN_ID   || null,
    enabled:  isPayPalConfigured() && !!process.env.PAYPAL_PLAN_ID,
  });
});

router.post('/subscription-approved', async (req: any, res) => {
  const sessionUser = req.session?.user;
  if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });

  const { subscriptionId } = req.body as { subscriptionId?: string };
  if (!subscriptionId) return res.status(400).json({ error: 'subscriptionId required' });

  if (!isPayPalConfigured()) return res.status(503).json({ error: 'PayPal not configured' });

  try {
    const subscription = await paypalRequest(`/v1/billing/subscriptions/${subscriptionId}`);

    const VALID_STATUSES = ['ACTIVE', 'APPROVED', 'APPROVAL_PENDING'];
    if (!subscription || !VALID_STATUSES.includes(subscription.status)) {
      return res.status(400).json({
        error: 'Subscription not in a valid state',
        status: subscription?.status ?? 'unknown',
      });
    }

    await storage.upsertUser(sessionUser.id, sessionUser.email);
    await storage.updateUserPayPalInfo(sessionUser.id, subscriptionId);

    res.json({ success: true, plan: 'premium', status: subscription.status });
  } catch (err: any) {
    req.log?.error({ err }, 'PayPal subscription-approved error');
    res.status(500).json({ error: err.message ?? 'Failed to activate subscription' });
  }
});

router.post('/subscription-cancel', async (req: any, res) => {
  const sessionUser = req.session?.user;
  if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });

  try {
    const user = await storage.getUser(sessionUser.id);
    if (!user?.paypalSubscriptionId) return res.status(400).json({ error: 'No PayPal subscription found' });

    await paypalRequest(`/v1/billing/subscriptions/${user.paypalSubscriptionId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'User requested cancellation' }),
    });

    await storage.updateUserPayPalInfo(sessionUser.id, null);
    res.json({ success: true });
  } catch (err: any) {
    req.log?.error({ err }, 'PayPal cancel error');
    res.status(500).json({ error: err.message ?? 'Failed to cancel subscription' });
  }
});

router.get('/subscription', async (req: any, res) => {
  const sessionUser = req.session?.user;
  if (!sessionUser) return res.json({ subscription: null, plan: 'free', provider: null });

  try {
    const user = await storage.getUser(sessionUser.id);
    if (!user?.paypalSubscriptionId) return res.json({ subscription: null, plan: 'free', provider: null });

    if (!isPayPalConfigured()) {
      return res.json({ subscription: { id: user.paypalSubscriptionId }, plan: 'premium', provider: 'paypal' });
    }

    const subscription = await paypalRequest(`/v1/billing/subscriptions/${user.paypalSubscriptionId}`);
    const active = ['ACTIVE', 'APPROVED'].includes(subscription?.status ?? '');

    res.json({
      subscription: active ? subscription : null,
      plan:     active ? 'premium' : 'free',
      provider: active ? 'paypal'  : null,
    });
  } catch (err: any) {
    req.log?.error({ err }, 'PayPal subscription fetch error');
    // If we can't reach PayPal, fall back to stored state
    try {
      const user = await storage.getUser(sessionUser.id);
      if (user?.paypalSubscriptionId) {
        return res.json({ subscription: { id: user.paypalSubscriptionId }, plan: 'premium', provider: 'paypal' });
      }
    } catch { /* ignore */ }
    res.json({ subscription: null, plan: 'free', provider: null });
  }
});

export default router;
