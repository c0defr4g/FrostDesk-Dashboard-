import { getUncachableStripeClient } from './stripeClient.js';

async function createProducts() {
  try {
    const stripe = await getUncachableStripeClient();
    console.log('Creating FrostPanel products in Stripe...');

    // Check if Premium plan already exists
    const existing = await stripe.products.search({
      query: "name:'FrostPanel Premium' AND active:'true'",
    });

    if (existing.data.length > 0) {
      console.log('FrostPanel Premium already exists — skipping.');
      console.log('Product ID:', existing.data[0].id);
      const prices = await stripe.prices.list({ product: existing.data[0].id, active: true });
      prices.data.forEach((p) => console.log('  Price:', p.id, `$${p.unit_amount! / 100}/${(p.recurring as any)?.interval}`));
      return;
    }

    // Create Premium product
    const premium = await stripe.products.create({
      name: 'FrostPanel Premium',
      description: 'Full access to all FrostPanel features. Unlimited panels, tickets, transcripts, and custom styling.',
      metadata: { tier: 'premium' },
    });
    console.log('Created product:', premium.name, `(${premium.id})`);

    // Monthly price: $5/month
    const monthlyPrice = await stripe.prices.create({
      product: premium.id,
      unit_amount: 500,
      currency: 'usd',
      recurring: { interval: 'month' },
    });
    console.log('Created price: $5.00/month —', monthlyPrice.id);

    console.log('\nDone! Products created in Stripe sandbox.');
    console.log('Webhooks will sync this data to your database automatically.');
  } catch (err: any) {
    console.error('Error creating products:', err.message);
    process.exit(1);
  }
}

createProducts();
