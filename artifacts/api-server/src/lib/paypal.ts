let cachedToken: { token: string; expires: number } | null = null;

function getBaseUrl(): string {
  return process.env.PAYPAL_SANDBOX === 'false'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

async function getAccessToken(): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expires) return cachedToken.token;

  const clientId = process.env.PAYPAL_CLIENT_ID;
  const secret   = process.env.PAYPAL_CLIENT_SECRET;
  if (!clientId || !secret) throw new Error('PayPal credentials not configured');

  const credentials = Buffer.from(`${clientId}:${secret}`).toString('base64');
  const res = await fetch(`${getBaseUrl()}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });

  const data = await res.json() as any;
  if (!data.access_token) {
    cachedToken = null;
    throw new Error(`PayPal auth failed: ${data.error_description ?? data.error ?? 'unknown'}`);
  }

  cachedToken = {
    token:   data.access_token,
    expires: Date.now() + ((data.expires_in ?? 3600) - 60) * 1000,
  };
  return cachedToken.token;
}

export async function paypalRequest(path: string, options: RequestInit = {}): Promise<any> {
  const token = await getAccessToken();
  const url   = `${getBaseUrl()}${path}`;
  const res   = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> ?? {}),
    },
  });

  const text = await res.text();
  let data: any;
  try { data = JSON.parse(text); } catch { data = { _raw: text }; }

  if (!res.ok) {
    const msg = data?.message ?? data?.error_description ?? data?.error ?? `HTTP ${res.status}`;
    throw new Error(`PayPal API error (${res.status}): ${msg}`);
  }

  return data;
}

export function isPayPalConfigured(): boolean {
  return !!(process.env.PAYPAL_CLIENT_ID && process.env.PAYPAL_CLIENT_SECRET);
}
