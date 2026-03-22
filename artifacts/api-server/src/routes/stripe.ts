import { Router, type IRouter } from 'express';
import { storage } from '../storage.js';
import { stripeService } from '../stripeService.js';

const router: IRouter = Router();

router.get('/products-with-prices', async (_req, res) => {
  try {
    const rows = await storage.listProductsWithPrices();
    const productsMap = new Map<string, any>();
    for (const row of rows as any[]) {
      if (!productsMap.has(row.product_id)) {
        productsMap.set(row.product_id, {
          id: row.product_id,
          name: row.product_name,
          description: row.product_description,
          active: row.product_active,
          metadata: row.product_metadata,
          prices: [],
        });
      }
      if (row.price_id) {
        productsMap.get(row.product_id).prices.push({
          id: row.price_id,
          unit_amount: row.unit_amount,
          currency: row.currency,
          recurring: row.recurring,
          active: row.price_active,
        });
      }
    }
    res.json({ data: Array.from(productsMap.values()) });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to fetch products', detail: err.message });
  }
});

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

router.post('/checkout', async (req: any, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });
    const { priceId } = req.body as { priceId: string };
    if (!priceId) return res.status(400).json({ error: 'priceId is required' });

    let user = await storage.getUser(sessionUser.id);
    if (!user) {
      user = await storage.upsertUser(sessionUser.id, sessionUser.email);
    }

    let customerId = user?.stripeCustomerId;
    if (!customerId) {
      const customer = await stripeService.createCustomer(sessionUser.email ?? '', sessionUser.id);
      await storage.updateUserStripeInfo(sessionUser.id, { stripeCustomerId: customer.id });
      customerId = customer.id;
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const session = await stripeService.createCheckoutSession(
      customerId,
      priceId,
      `${baseUrl}/checkout/success`,
      `${baseUrl}/checkout/cancel`,
    );
    res.json({ url: session.url });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create checkout session', detail: err.message });
  }
});

router.post('/checkout-with-coupon', async (req: any, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });
    const { priceId, couponCode, discountPercent } = req.body as {
      priceId: string; couponCode: string; discountPercent: number;
    };
    if (!priceId || !couponCode || !discountPercent) {
      return res.status(400).json({ error: 'priceId, couponCode and discountPercent are required' });
    }
    if (discountPercent <= 0 || discountPercent >= 100) {
      return res.status(400).json({ error: 'discountPercent must be between 1 and 99' });
    }

    let user = await storage.getUser(sessionUser.id);
    if (!user) user = await storage.upsertUser(sessionUser.id, sessionUser.email);

    let customerId = user?.stripeCustomerId;
    if (!customerId) {
      const customer = await stripeService.createCustomer(sessionUser.email ?? '', sessionUser.id);
      await storage.updateUserStripeInfo(sessionUser.id, { stripeCustomerId: customer.id });
      customerId = customer.id;
    }

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const encodedCode = encodeURIComponent(couponCode);
    const session = await stripeService.createDiscountedCheckoutSession(
      customerId,
      priceId,
      discountPercent,
      couponCode,
      sessionUser.id,
      `${baseUrl}/checkout/success?coupon=${encodedCode}`,
      `${baseUrl}/checkout/cancel`,
    );
    res.json({ url: session.url });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create discounted checkout session', detail: err.message });
  }
});

router.post('/portal', async (req: any, res) => {
  try {
    const sessionUser = req.session?.user;
    if (!sessionUser) return res.status(401).json({ error: 'Not authenticated' });
    const user = await storage.getUser(sessionUser.id);
    if (!user?.stripeCustomerId) return res.status(400).json({ error: 'No Stripe customer found' });

    const baseUrl = `${req.protocol}://${req.get('host')}`;
    const portalSession = await stripeService.createCustomerPortalSession(user.stripeCustomerId, baseUrl);
    res.json({ url: portalSession.url });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to create portal session', detail: err.message });
  }
});

export default router;
