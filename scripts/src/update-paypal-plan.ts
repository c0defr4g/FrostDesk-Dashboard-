/**
 * Creates a new PayPal billing plan at $0.10/month and deactivates the old one.
 * Run with: pnpm --filter @workspace/scripts exec tsx src/update-paypal-plan.ts
 */
const PAYPAL_BASE_URL =
  process.env.PAYPAL_SANDBOX === 'false'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';

async function getToken(): Promise<string> {
  const creds = Buffer.from(`${process.env.PAYPAL_CLIENT_ID}:${process.env.PAYPAL_CLIENT_SECRET}`).toString('base64');
  const res = await fetch(`${PAYPAL_BASE_URL}/v1/oauth2/token`, {
    method: 'POST',
    headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  return ((await res.json()) as any).access_token;
}

async function req(method: string, path: string, body: object | null, token: string): Promise<any> {
  const res = await fetch(`${PAYPAL_BASE_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (res.status === 204) return null;
  return res.json();
}

async function main() {
  const token = await getToken();
  console.log('Access token obtained.');

  // Deactivate old plan
  const oldPlanId = process.env.PAYPAL_PLAN_ID;
  if (oldPlanId) {
    await req('POST', `/v1/billing/plans/${oldPlanId}/deactivate`, null, token);
    console.log('Deactivated old plan:', oldPlanId);
  }

  // Find the existing product
  const plans = await req('GET', '/v1/billing/plans?page_size=20', null, token) as any;
  const oldPlan = (plans.plans ?? []).find((p: any) => p.id === oldPlanId);
  let productId = oldPlan?.product_id;

  if (!productId) {
    // Create product if needed
    const product = await req('POST', '/v1/catalogs/products', {
      name: 'FrostPanel Premium', description: 'Full FrostPanel features', type: 'SERVICE', category: 'SOFTWARE',
    }, token) as any;
    productId = product.id;
    console.log('Created product:', productId);
  }

  // Create new plan at $0.10/month
  const plan = await req('POST', '/v1/billing/plans', {
    product_id: productId,
    name: 'FrostPanel Premium Monthly',
    description: 'FrostPanel Premium — $0.10/month',
    status: 'ACTIVE',
    billing_cycles: [{
      frequency: { interval_unit: 'MONTH', interval_count: 1 },
      tenure_type: 'REGULAR', sequence: 1, total_cycles: 0,
      pricing_scheme: { fixed_price: { value: '0.10', currency_code: 'USD' } },
    }],
    payment_preferences: {
      auto_bill_outstanding: true,
      setup_fee: { value: '0', currency_code: 'USD' },
      setup_fee_failure_action: 'CONTINUE',
      payment_failure_threshold: 3,
    },
  }, token) as any;

  console.log('New plan:', plan.id, '— $0.10/month');
  console.log('\nSet this env var:\nPAYPAL_PLAN_ID=' + plan.id);
}

main().catch(err => { console.error(err.message); process.exit(1); });
