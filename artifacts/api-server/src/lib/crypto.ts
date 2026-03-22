// Crypto price + blockchain verification utilities

export type CoinType = 'btc' | 'ltc' | 'usdt';

const COINGECKO_IDS: Record<CoinType, string> = {
  btc:  'bitcoin',
  ltc:  'litecoin',
  usdt: 'tether',
};

// ─── Price fetching ────────────────────────────────────────────────────────────

let priceCache: { prices: Record<CoinType, number>; fetchedAt: number } | null = null;

export async function getCryptoPrices(): Promise<Record<CoinType, number>> {
  if (priceCache && Date.now() - priceCache.fetchedAt < 5 * 60 * 1000) {
    return priceCache.prices;
  }
  const ids = Object.values(COINGECKO_IDS).join(',');
  const res  = await fetch(
    `https://api.coingecko.com/api/v3/simple/price?ids=${ids}&vs_currencies=usd`,
    { headers: { Accept: 'application/json' } }
  );
  const data = await res.json() as any;
  const prices: Record<CoinType, number> = {
    btc:  data.bitcoin?.usd  ?? 0,
    ltc:  data.litecoin?.usd ?? 0,
    usdt: 1, // stable
  };
  priceCache = { prices, fetchedAt: Date.now() };
  return prices;
}

export async function usdToCrypto(usd: number, coin: CoinType): Promise<string> {
  const prices = await getCryptoPrices();
  const price  = prices[coin];
  if (!price) throw new Error(`No price for ${coin}`);
  const amount = usd / price;
  return coin === 'usdt'
    ? amount.toFixed(2)
    : amount.toFixed(8);
}

// ─── Wallet addresses ──────────────────────────────────────────────────────────

export function getWalletAddress(coin: CoinType): string {
  const envMap: Record<CoinType, string> = {
    btc:  process.env.CRYPTO_BTC_ADDRESS  ?? '',
    ltc:  process.env.CRYPTO_LTC_ADDRESS  ?? '',
    usdt: process.env.CRYPTO_USDT_ADDRESS ?? '',
  };
  const addr = envMap[coin];
  if (!addr) throw new Error(`Wallet address for ${coin.toUpperCase()} not configured`);
  return addr;
}

export function getNetwork(coin: CoinType): string {
  const networks: Record<CoinType, string> = {
    btc:  'Bitcoin (BTC)',
    ltc:  'Litecoin (LTC)',
    usdt: 'TRON (TRC20)',
  };
  return networks[coin];
}

// ─── Blockchain verification ───────────────────────────────────────────────────

/** Check if the address has received at least `amountCrypto` since `since` date */
export async function checkPaymentReceived(
  coin: CoinType,
  address: string,
  amountCrypto: string,
  since: Date
): Promise<{ received: boolean; txHash?: string }> {
  try {
    switch (coin) {
      case 'btc':  return await checkBtc(address, amountCrypto, since);
      case 'ltc':  return await checkLtc(address, amountCrypto, since);
      case 'usdt': return await checkUsdt(address, amountCrypto, since);
      default:     return { received: false };
    }
  } catch {
    return { received: false };
  }
}

async function checkBtc(address: string, amount: string, since: Date) {
  const target = Math.round(parseFloat(amount) * 1e8); // satoshis
  const res    = await fetch(`https://blockchain.info/rawaddr/${address}?limit=10`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) return { received: false };
  const data   = await res.json() as any;
  const txs: any[] = data.txs ?? [];
  for (const tx of txs) {
    const txTime = new Date(tx.time * 1000);
    if (txTime < since) continue;
    const received = (tx.out ?? [])
      .filter((o: any) => o.addr === address)
      .reduce((sum: number, o: any) => sum + (o.value ?? 0), 0);
    if (received >= target) return { received: true, txHash: tx.hash };
  }
  return { received: false };
}

async function checkLtc(address: string, amount: string, since: Date) {
  const target = Math.round(parseFloat(amount) * 1e8); // litoshis
  const res    = await fetch(
    `https://api.blockcypher.com/v1/ltc/main/addrs/${address}/full?limit=5`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) return { received: false };
  const data = await res.json() as any;
  const txs: any[] = data.txs ?? [];
  for (const tx of txs) {
    const txTime = tx.received ? new Date(tx.received) : new Date(0);
    if (txTime < since) continue;
    const received = (tx.outputs ?? [])
      .filter((o: any) => (o.addresses ?? []).includes(address))
      .reduce((sum: number, o: any) => sum + (o.value ?? 0), 0);
    if (received >= target) return { received: true, txHash: tx.hash };
  }
  return { received: false };
}

async function checkUsdt(address: string, amount: string, since: Date) {
  // TRC20 USDT contract: TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t
  const target = parseFloat(amount) * 1e6; // USDT has 6 decimals on TRC20
  const sinceMs = since.getTime();
  const res = await fetch(
    `https://apilist.tronscanapi.com/api/token_trc20/transfers?toAddress=${address}&limit=10&tokenId=TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t`,
    { headers: { Accept: 'application/json' } }
  );
  if (!res.ok) return { received: false };
  const data = await res.json() as any;
  const list: any[] = data.token_transfers ?? [];
  for (const tx of list) {
    const txTime = tx.block_ts ?? 0;
    if (txTime < sinceMs) continue;
    const value = parseFloat(tx.quant ?? '0');
    if (value >= target) return { received: true, txHash: tx.transaction_id };
  }
  return { received: false };
}
