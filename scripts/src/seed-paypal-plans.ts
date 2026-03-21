/**
 * Creates a PayPal Product and Billing Plan for FrostPanel Premium ($5/month).
 * Run with: pnpm --filter @workspace/scripts exec tsx src/seed-paypal-plans.ts
 * Set PAYPAL_PLAN_ID env var to the plan ID printed by this script.
 */

const PAYPAL_BASE_URL =
  process.env.PAYPAL_SANDBOX === 'false'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

async function getAccessToken(): Promise<string> {
  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret   = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) throw new Error('PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET env vars are required');
  const credentials = Buffer.from(`${clientId}:${secret}`).toString('base64');
  const res = await fetch(`${PAYPAL_BASE_URL}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  const data = await res.json() as any;
  return data.access_token;
}

async function paypalPost(path: string, body: object, token: string): Promise<any> {
  const res = await fetch(`${PAYPAL_BASE_URL}${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.json();
}

async function paypalGet(path: string, token: string): Promise<any> {
  const res = await fetch(`${PAYPAL_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return res.json();
}

async function main() {
  console.log('Using PayPal sandbox:', process.env.PAYPAL_SANDBOX !== 'false');

  const token = await getAccessToken();
  console.log('Access token obtained.');

  // List existing plans to avoid duplicates
  const existingPlans = await paypalGet('/v1/billing/plans?page_size=20', token) as any;
  const existing = (existingPlans.plans ?? []).find((p: any) => p.name === 'FrostPanel Premium Monthly');
  if (existing) {
    console.log('Plan already exists:', existing.id);
    console.log('\nSet this env var:\nPAYPAL_PLAN_ID=' + existing.id);
    return;
  }

  // 1. Create product
  const product = await paypalPost('/v1/catalogs/products', {
    name:        'FrostPanel Premium',
    description: 'Full access to all FrostPanel features. Unlimited panels, tickets, and custom styling.',
    type:        'SERVICE',
    category:    'SOFTWARE',
  }, token) as any;
  console.log('Created product:', product.id);

  // 2. Create billing plan
  const plan = await paypalPost('/v1/billing/plans', {
    product_id:   product.id,
    name:         'FrostPanel Premium Monthly',
    description:  'FrostPanel Premium subscription — $5/month',
    status:       'ACTIVE',
    billing_cycles: [
      {
        frequency:     { interval_unit: 'MONTH', interval_count: 1 },
        tenure_type:   'REGULAR',
        sequence:      1,
        total_cycles:  0,
        pricing_scheme: { fixed_price: { value: '5', currency_code: 'USD' } },
      },
    ],
    payment_preferences: {
      auto_bill_outstanding:     true,
      setup_fee:                 { value: '0', currency_code: 'USD' },
      setup_fee_failure_action:  'CONTINUE',
      payment_failure_threshold: 3,
    },
  }, token) as any;

  console.log('Created plan:', plan.id, '— $5/month');
  console.log('\nSet this env var:\nPAYPAL_PLAN_ID=' + plan.id);
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
