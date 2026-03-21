import { Router, type IRouter } from 'express';
import { paypalRequest, isPayPalConfigured } from '../lib/paypal.js';
import { storage } from '../storage.js';

const router: IRouter = Router();

router.get('/config', (_req, res) => {
  res.json({
    clientId: process.env.PAYPAL_CLIENT_ID || null,
    planId:   process.env.PAYPAL_PLAN_ID || null,
    enabled:  isPayPalConfigured() && !!process.env.PAYPAL_PLAN_ID,
  });
});

router.post('/subscription-approved', async (req: any, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });

    const { subscriptionId } = req.body as { subscriptionId: string };
    if (!subscriptionId) return res.status(400).json({ error: 'subscriptionId required' });

    if (!isPayPalConfigured()) return res.status(503).json({ error: 'PayPal not configured' });

    const subscription = await paypalRequest(`/v1/billing/subscriptions/${subscriptionId}`);

    if (!subscription || !['ACTIVE', 'APPROVED'].includes(subscription.status)) {
      return res.status(400).json({ error: 'Subscription not active', status: subscription?.status });
    }

    await storage.upsertUser(sessionUser.id, sessionUser.email);
    await storage.updateUserPayPalInfo(sessionUser.id, subscriptionId);

    res.json({ success: true, plan: 'premium' });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to activate subscription', detail: err.message });
  }
});

router.post('/subscription-cancel', async (req: any, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });

    const user = await storage.getUser(sessionUser.id);
    if (!user?.paypalSubscriptionId) return res.status(400).json({ error: 'No PayPal subscription found' });

    await paypalRequest(`/v1/billing/subscriptions/${user.paypalSubscriptionId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: 'User requested cancellation' }),
    });

    await storage.updateUserPayPalInfo(sessionUser.id, null);
    res.json({ success: true });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to cancel subscription', detail: err.message });
  }
});

router.get('/subscription', async (req: any, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.json({ subscription: null, plan: 'free', provider: null });

    const user = await storage.getUser(sessionUser.id);
    if (!user?.paypalSubscriptionId) return res.json({ subscription: null, plan: 'free', provider: null });

    if (!isPayPalConfigured()) return res.json({ subscription: { id: user.paypalSubscriptionId }, plan: 'premium', provider: 'paypal' });

    const subscription = await paypalRequest(`/v1/billing/subscriptions/${user.paypalSubscriptionId}`);
    const active = subscription?.status === 'ACTIVE';

    res.json({
      subscription: active ? subscription : null,
      plan:     active ? 'premium' : 'free',
      provider: active ? 'paypal'  : null,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch PayPal subscription', detail: err.message });
  }
});

export default router;
