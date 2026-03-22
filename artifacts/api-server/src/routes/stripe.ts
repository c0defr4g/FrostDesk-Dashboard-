import { Router, type IRouter } from 'express';
import { storage } from '../storage.js';

const router: IRouter = Router();

router.get('/subscription', async (req: any, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.json({ subscription: null, plan: 'free' });
    const user = await storage.getUser(sessionUser.id);
    if (!user?.stripeSubscriptionId) return res.json({ subscription: null, plan: 'free' });
    const subscription = await storage.getSubscription(user.stripeSubscriptionId);
    const plan = subscription?.status === 'active' ? 'premium' : 'free';
    res.json({ subscription, plan });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch subscription', detail: err.message });
  }
});

export default router;
