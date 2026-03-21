/**
 * Creates a PayPal Product and Billing Plan for FrostPanel Premium ($0.10/month).
 * Run with: pnpm --filter @workspace/scripts exec tsx src/seed-paypal-plans.ts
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
  if (!data.access_token) {
    console.error('Token response:', JSON.stringify(data, null, 2));
    throw new Error('Failed to get access token');
  }
  return data.access_token;
}

async function paypalPost(path: string, body: object, token: string): Promise<any> {
  const res = await fetch(`${PAYPAL_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'PayPal-Request-Id': `frostpanel-${Date.now()}`,
      Prefer: 'return=representation',
    },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  try { return JSON.parse(text); } catch { return { _raw: text }; }
}

async function paypalGet(path: string, token: string): Promise<any> {
  const res = await fetch(`${PAYPAL_BASE_URL}${path}`, {
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  return res.json();
}

async function main() {
  console.log('Using PayPal sandbox:', process.env.PAYPAL_SANDBOX !== 'false');
  console.log('Base URL:', PAYPAL_BASE_URL);

  const token = await getAccessToken();
  console.log('Access token obtained.');

  // Check if a plan already exists with this name
  const existingPlans = await paypalGet('/v1/billing/plans?page_size=20&status=ACTIVE', token) as any;
  const existing = (existingPlans.plans ?? []).find((p: any) => p.name === 'FrostPanel Premium Monthly');
  if (existing) {
    console.log('Plan already exists:', existing.id);
    console.log('\nSet this env var:\nPAYPAL_PLAN_ID=' + existing.id);
    return;
  }

  // 1. Create product
  const productBody = {
    name:        'FrostPanel Premium',
    description: 'Full access to all FrostPanel features.',
    type:        'SERVICE',
    category:    'SOFTWARE',
  };
  const product = await paypalPost('/v1/catalogs/products', productBody, token);
  console.log('Product response:', JSON.stringify(product, null, 2));

  const productId = product.id;
  if (!productId) throw new Error('Failed to create product — see response above');

  // 2. Create billing plan
  const planBody = {
    product_id:   productId,
    name:         'FrostPanel Premium Monthly',
    description:  'FrostPanel Premium — $0.10/month',
    status:       'ACTIVE',
    billing_cycles: [
      {
        frequency:       { interval_unit: 'MONTH', interval_count: 1 },
        tenure_type:     'REGULAR',
        sequence:        1,
        total_cycles:    0,
        pricing_scheme:  { fixed_price: { value: '0.10', currency_code: 'USD' } },
      },
    ],
    payment_preferences: {
      auto_bill_outstanding:     true,
      setup_fee:                 { value: '0', currency_code: 'USD' },
      setup_fee_failure_action:  'CONTINUE',
      payment_failure_threshold: 3,
    },
  };
  const plan = await paypalPost('/v1/billing/plans', planBody, token);
  console.log('Plan response:', JSON.stringify(plan, null, 2));

  const planId = plan.id;
  if (!planId) throw new Error('Failed to create plan — see response above');

  console.log('\nCreated plan:', planId, '— $0.10/month');
  console.log('\nSet this env var:\nPAYPAL_PLAN_ID=' + planId);
}

main().catch((err) => {
  console.error('Error:', err.message);
  process.exit(1);
});
