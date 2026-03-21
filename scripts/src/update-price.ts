import { getUncachableStripeClient } from './stripeClient.js';

const NEW_AMOUNT = 10; // $0.10 in cents

async function main() {
  const stripe = await getUncachableStripeClient();

  // Find the Premium product
  const products = await stripe.products.search({ query: "name:'FrostPanel Premium' AND active:'true'" });
  if (!products.data.length) { console.error('Premium product not found'); process.exit(1); }
  const product = products.data[0];
  console.log('Product:', product.id);

  // Archive all existing active prices
  const existing = await stripe.prices.list({ product: product.id, active: true });
  for (const p of existing.data) {
    await stripe.prices.update(p.id, { active: false });
    console.log('Archived price:', p.id);
  }

  // Create new price at $0.10/month
  const newPrice = await stripe.prices.create({
    product: product.id,
    unit_amount: NEW_AMOUNT,
    currency: 'usd',
    recurring: { interval: 'month' },
  });
  console.log('New price:', newPrice.id, `— $${NEW_AMOUNT / 100}/month`);
}

main().catch(err => { console.error(err.message); process.exit(1); });
