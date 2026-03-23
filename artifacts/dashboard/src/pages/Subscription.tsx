import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { Check, Zap, Crown, Loader2, Star, LogIn, Copy, CheckCheck, Clock, RefreshCw, ShieldCheck, Ticket } from "lucide-react";
import { ServerLayout } from "@/components/layout/ServerLayout";

// ── Types ──────────────────────────────────────────────────────────────────────

type CoinType = 'btc' | 'ltc' | 'usdt';

interface CryptoPayment {
  paymentId:   string;
  address:     string;
  amountCrypto: string;
  coin:        CoinType;
  network:     string;
  expiresAt:   string;
}

interface SubStatus {
  plan: "free" | "premium";
  provider: "stripe" | "paypal" | "crypto" | null;
  subscription: any;
}

interface PayPalConfig {
  clientId: string | null;
  planId:   string | null;
  enabled:  boolean;
}

interface CryptoConfig { btc: boolean; ltc: boolean; usdt: boolean; }

// ── Static data ───────────────────────────────────────────────────────────────

const FREE_FEATURES = [
  "Up to 1 ticket panel",
  "Up to 50 tickets/month",
  "Basic ticket management",
  "Open & close tickets",
  "Basic transcripts",
];

const PREMIUM_FEATURES = [
  "Unlimited ticket panels",
  "Unlimited tickets",
  "Full lifecycle management",
  "HTML transcripts",
  "Custom button styles & colors",
  "Custom embed colors",
  "Priority support",
  "Advanced analytics",
];

const COIN_META: Record<CoinType, { label: string; color: string; bg: string; icon: string }> = {
  btc:  { label: "Bitcoin",  color: "text-orange-400",  bg: "bg-orange-500/10 border-orange-500/30",  icon: "₿" },
  ltc:  { label: "Litecoin", color: "text-blue-400",    bg: "bg-blue-500/10 border-blue-500/30",      icon: "Ł" },
  usdt: { label: "USDT",     color: "text-green-400",   bg: "bg-green-500/10 border-green-500/30",    icon: "₮" },
};

const PENDING_KEY = "frostpanel_pending_paypal_sub";

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatCountdown(expiresAt: string) {
  const ms = new Date(expiresAt).getTime() - Date.now();
  if (ms <= 0) return "Expired";
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function QRCode({ data, size = 140 }: { data: string; size?: number }) {
  const url = `https://api.qrserver.com/v1/create-qr-code/?data=${encodeURIComponent(data)}&size=${size}x${size}&margin=8&color=ffffff&bgcolor=1a1a2e`;
  return (
    <img
      src={url}
      alt="QR Code"
      width={size}
      height={size}
      className="rounded-xl border border-white/10"
    />
  );
}

function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };
  return (
    <button
      onClick={copy}
      className="shrink-0 p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-colors"
      title="Copy"
    >
      {copied
        ? <CheckCheck className="w-3.5 h-3.5 text-green-400" />
        : <Copy className="w-3.5 h-3.5 text-muted-foreground" />}
    </button>
  );
}

// ── Crypto payment modal ───────────────────────────────────────────────────────

function CryptoPaymentPanel({
  payment,
  onConfirmed,
  onExpired,
  apiBase,
}: {
  payment: CryptoPayment;
  onConfirmed: (txHash?: string) => void;
  onExpired: () => void;
  apiBase: string;
}) {
  const [countdown, setCountdown] = useState(formatCountdown(payment.expiresAt));
  const [checking,  setChecking]  = useState(false);
  const meta = COIN_META[payment.coin];

  // Countdown timer
  useEffect(() => {
    const t = setInterval(() => {
      const val = formatCountdown(payment.expiresAt);
      setCountdown(val);
      if (val === "Expired") onExpired();
    }, 1000);
    return () => clearInterval(t);
  }, [payment.expiresAt]);

  // Poll backend every 30 s
  useEffect(() => {
    const poll = async () => {
      try {
        const res  = await fetch(`${apiBase}/api/crypto/payment/${payment.paymentId}`, { credentials: "include" });
        const data = await res.json();
        if (data.status === 'paid')    onConfirmed(data.txHash);
        if (data.status === 'expired') onExpired();
      } catch { /* ignore */ }
    };
    const t = setInterval(poll, 30_000);
    return () => clearInterval(t);
  }, [payment.paymentId]);

  const handleManualCheck = async () => {
    setChecking(true);
    try {
      const res  = await fetch(`${apiBase}/api/crypto/payment/${payment.paymentId}`, { credentials: "include" });
      const data = await res.json();
      if (data.status === 'paid')    onConfirmed(data.txHash);
      if (data.status === 'expired') onExpired();
    } finally {
      setChecking(false);
    }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
      {/* Header */}
      <div className={`px-5 py-4 flex items-center justify-between border-b border-white/[0.06] ${meta.bg} bg-opacity-50`}>
        <div className="flex items-center gap-3">
          <span className={`text-2xl font-black ${meta.color}`}>{meta.icon}</span>
          <div>
            <p className={`font-semibold text-sm ${meta.color}`}>{meta.label} Payment</p>
            <p className="text-xs text-muted-foreground">{payment.network}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Clock className="w-3.5 h-3.5" />
          <span className={countdown === "Expired" ? "text-red-400" : ""}>{countdown}</span>
        </div>
      </div>

      <div className="p-5 space-y-5">
        {/* Amount + QR side by side */}
        <div className="flex gap-4 items-start">
          <div className="flex-1 space-y-4">
            {/* Amount */}
            <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-1">Exact Amount to Send</p>
              <div className="flex items-center gap-2">
                <p className={`text-xl font-black ${meta.color}`}>
                  {payment.amountCrypto} {payment.coin.toUpperCase()}
                </p>
                <CopyBtn text={payment.amountCrypto} />
              </div>
              <p className="text-xs text-muted-foreground mt-1">≈ $0.10 USD</p>
            </div>

            {/* Network warning */}
            <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 px-4 py-3 flex gap-2 items-start">
              <ShieldCheck className="w-4 h-4 text-yellow-400 mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-yellow-400">Network: {payment.network}</p>
                <p className="text-xs text-yellow-400/70 mt-0.5">
                  {payment.coin === 'usdt'
                    ? 'Only send via TRC20 network. Do NOT use ERC20 or BEP20.'
                    : `Send only on the ${meta.label} network.`}
                </p>
              </div>
            </div>
          </div>

          {/* QR */}
          <QRCode data={payment.address} size={120} />
        </div>

        {/* Address */}
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <p className="text-[10px] uppercase tracking-widest text-muted-foreground mb-2">Wallet Address</p>
          <div className="flex items-center gap-2">
            <p className="text-xs font-mono text-white break-all flex-1">{payment.address}</p>
            <CopyBtn text={payment.address} />
          </div>
        </div>

        {/* Instruction */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
          <p className="text-xs text-primary/90 font-medium">
            Send the exact amount to this address. Payment will be confirmed automatically within 1–5 minutes after the blockchain confirms the transaction.
          </p>
        </div>

        {/* Check manually */}
        <button
          onClick={handleManualCheck}
          disabled={checking}
          className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm text-muted-foreground hover:text-white transition-colors disabled:opacity-50"
        >
          {checking
            ? <Loader2 className="w-4 h-4 animate-spin" />
            : <RefreshCw className="w-4 h-4" />}
          Check Payment Status
        </button>
      </div>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function Subscription() {
  const { guildId } = useParams<{ guildId: string }>();
  const [, navigate]  = useLocation();
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

  const [status,        setStatus]        = useState<SubStatus | null>(null);
  const [paypalConfig,  setPaypalConfig]  = useState<PayPalConfig | null>(null);
  const [cryptoConfig,  setCryptoConfig]  = useState<CryptoConfig | null>(null);
  const [loading,       setLoading]       = useState(true);
  const [selectedCoin,  setSelectedCoin]  = useState<CoinType | null>(null);
  const [cryptoPayment, setCryptoPayment] = useState<CryptoPayment | null>(null);
  const [creatingPay,   setCreatingPay]   = useState(false);
  const [cancelLoading, setCancelLoading] = useState(false);
  const [error,         setError]         = useState<string | null>(null);
  const [success,       setSuccess]       = useState<string | null>(null);
  const [sessionExpired,setSessionExpired]= useState(false);

  // ── Load subscription status ─────────────────────────────────────────────

  const activatePayPal = async (subscriptionId: string): Promise<boolean> => {
    const res  = await fetch(`${apiBase}/api/paypal/subscription-approved`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscriptionId }),
    });
    const data = await res.json();
    if (res.status === 401) {
      sessionStorage.setItem(PENDING_KEY, subscriptionId);
      setSessionExpired(true);
      return false;
    }
    if (data.success) {
      sessionStorage.removeItem(PENDING_KEY);
      setStatus({ plan: "premium", provider: "paypal", subscription: { id: subscriptionId } });
      setSuccess("PayPal subscription activated! Welcome to Premium.");
      return true;
    }
    setError(data.error ?? "Failed to activate subscription");
    return false;
  };

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [paypalSubRes, ppConfigRes, cryptoConfigRes, stripeSubRes, meRes] = await Promise.all([
          fetch(`${apiBase}/api/paypal/subscription`,        { credentials: "include" }),
          fetch(`${apiBase}/api/paypal/config`,              { credentials: "include" }),
          fetch(`${apiBase}/api/crypto/config`,              { credentials: "include" }),
          fetch(`${apiBase}/api/stripe/subscription`,        { credentials: "include" }),
          fetch(`${apiBase}/api/auth/me`,                    { credentials: "include" }),
        ]);

        const [paypalSub, ppConfig, cryptoCfg, stripeSub, me] = await Promise.all([
          paypalSubRes.ok  ? paypalSubRes.json()  : null,
          ppConfigRes.ok   ? ppConfigRes.json()   : null,
          cryptoConfigRes.ok ? cryptoConfigRes.json() : null,
          stripeSubRes.ok  ? stripeSubRes.json()  : null,
          meRes.ok         ? meRes.json()         : null,
        ]);

        if (ppConfig)    setPaypalConfig(ppConfig);
        if (cryptoCfg)   setCryptoConfig(cryptoCfg);

        if (paypalSub?.plan === "premium") {
          setStatus({ plan: "premium", provider: "paypal", subscription: paypalSub.subscription });
        } else if (stripeSub?.plan === "premium") {
          setStatus({ plan: "premium", provider: "stripe", subscription: stripeSub.subscription });
        } else if (me?.plan === "premium") {
          // Crypto payment, coupon, or admin grant — detected via auth/me
          setStatus({ plan: "premium", provider: (me.provider ?? "crypto") as any, subscription: null });
        } else {
          setStatus({ plan: "free", provider: null, subscription: null });

          const pendingSub = sessionStorage.getItem(PENDING_KEY);
          if (pendingSub && paypalSubRes.status !== 401) {
            await activatePayPal(pendingSub);
          }
        }
      } catch {
        setError("Could not load subscription info. Please try again.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [apiBase]);

  // ── Crypto payment ────────────────────────────────────────────────────────

  const handleCreateCryptoPayment = async (coin: CoinType) => {
    setError(null);
    setCreatingPay(true);
    setSelectedCoin(coin);
    try {
      const res  = await fetch(`${apiBase}/api/crypto/create-payment`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coin, planId: "premium" }),
      });
      const data = await res.json();
      if (res.status === 401) { setSessionExpired(true); return; }
      if (!res.ok) { setError(data.error ?? "Failed to create payment"); return; }
      setCryptoPayment(data);
    } catch {
      setError("Failed to create crypto payment. Please try again.");
    } finally {
      setCreatingPay(false);
    }
  };

  const handleCryptoConfirmed = (txHash?: string) => {
    setStatus({ plan: "premium", provider: "crypto", subscription: { txHash } });
    setCryptoPayment(null);
    setSuccess("🎉 Crypto payment confirmed! Premium activated.");
  };

  // ── PayPal ────────────────────────────────────────────────────────────────

  const handlePayPalApproval = async (subscriptionId: string) => {
    setError(null);
    await activatePayPal(subscriptionId);
  };

  const handlePayPalCancel = async () => {
    setCancelLoading(true); setError(null);
    try {
      const res  = await fetch(`${apiBase}/api/paypal/subscription-cancel`, { method: "POST", credentials: "include" });
      const data = await res.json();
      if (data.success) {
        setStatus({ plan: "free", provider: null, subscription: null });
        setSuccess("PayPal subscription cancelled.");
      } else {
        setError(data.error ?? "Failed to cancel");
      }
    } catch {
      setError("Failed to cancel.");
    } finally {
      setCancelLoading(false);
    }
  };

  // ── Computed ──────────────────────────────────────────────────────────────

  const isPremium   = status?.plan === "premium";
  const isPayPalPro = isPremium && status?.provider === "paypal";
  const ppEnabled   = paypalConfig?.enabled && !!paypalConfig.clientId && !!paypalConfig.planId;
  const cryptoCoins = (cryptoConfig
    ? (Object.entries(cryptoConfig) as [CoinType, boolean][]).filter(([, v]) => v).map(([k]) => k)
    : []) as CoinType[];
  const cryptoEnabled = cryptoCoins.length > 0;

  return (
    <ServerLayout guildId={guildId ?? ""}>
    <div className="max-w-4xl mx-auto space-y-8">

      {/* Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-2xl font-bold text-white">Subscription</h1>
          {isPremium ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/20 text-primary border border-primary/30">
              <Crown className="w-3 h-3" /> Premium Active
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/10 text-muted-foreground border border-white/10">
              Free Plan
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">Manage your FrostPanel plan and billing.</p>
      </div>

      {/* Session expired */}
      {sessionExpired && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-5 py-4 space-y-3">
          <p className="text-sm font-semibold text-yellow-400">Payment received — please log in to activate</p>
          <p className="text-xs text-yellow-400/80">Your session expired during checkout. Log back in to complete activation.</p>
          <button
            onClick={() => { window.location.href = `${apiBase}/api/auth/discord`; }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-yellow-500/20 hover:bg-yellow-500/30 border border-yellow-500/30 text-sm font-semibold text-yellow-300 transition-colors"
          >
            <LogIn className="w-4 h-4" /> Log In to Activate
          </button>
        </div>
      )}

      {error   && !sessionExpired && <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>}
      {success && <div className="rounded-xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-400">{success}</div>}

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Premium active banner */}
          {isPremium && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30">
                    <Crown className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">Premium Plan Active</p>
                    <p className="text-xs text-muted-foreground">
                      via {status?.provider === "paypal" ? "PayPal"
                         : status?.provider === "stripe" ? "Credit card (Stripe)"
                         : "Coupon / Crypto / Admin grant"}
                    </p>
                  </div>
                </div>
                {isPayPalPro && (
                  <button
                    onClick={handlePayPalCancel}
                    disabled={cancelLoading}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-sm font-medium text-red-400 transition-colors disabled:opacity-50"
                  >
                    {cancelLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                    Cancel PayPal Sub
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Plans grid */}
          <div className="grid md:grid-cols-2 gap-5">
            {/* Free card */}
            <div className={`relative rounded-2xl border p-6 flex flex-col gap-5 ${!isPremium ? "border-white/20 bg-card" : "border-white/10 bg-card/50"}`}>
              {!isPremium && (
                <span className="absolute top-4 right-4 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-white/10 text-muted-foreground border border-white/10">
                  Current
                </span>
              )}
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center">
                  <Zap className="w-5 h-5 text-muted-foreground" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-white">Free</h3>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-3xl font-black text-white">$0</span>
                    <span className="text-sm text-muted-foreground">/month</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">Get started with basic ticketing.</p>
              </div>
              <ul className="space-y-2 flex-1">
                {FREE_FEATURES.map(f => (
                  <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-white/30 mt-0.5 shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <button disabled className="w-full py-2.5 rounded-xl border border-white/10 bg-white/5 text-sm font-medium text-muted-foreground cursor-default">
                {!isPremium ? "Your Current Plan" : "Free Plan"}
              </button>
            </div>

            {/* Premium card */}
            <div className={`relative rounded-2xl border p-6 flex flex-col gap-5 overflow-hidden ${isPremium ? "border-primary/40 bg-primary/5" : "border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-card"}`}>
              <div className="absolute inset-0 pointer-events-none rounded-2xl ring-1 ring-inset ring-primary/20" />
              {isPremium && (
                <span className="absolute top-4 right-4 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                  Active
                </span>
              )}
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center">
                  <Crown className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-white">Premium</h3>
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-bold bg-primary/20 text-primary border border-primary/30">
                      <Star className="w-2.5 h-2.5" /> BEST
                    </span>
                  </div>
                  <div className="flex items-baseline gap-1 mt-1">
                    <span className="text-3xl font-black text-white">$0.10</span>
                    <span className="text-sm text-muted-foreground">/month</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">Full power. No limits. Built for serious communities.</p>
              </div>

              <ul className="space-y-2 flex-1">
                {PREMIUM_FEATURES.map(f => (
                  <li key={f} className="flex items-start gap-2 text-sm text-white/80">
                    <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" /> {f}
                  </li>
                ))}
              </ul>

              {isPremium ? (
                <div className="rounded-xl border border-primary/20 bg-primary/10 px-4 py-3 space-y-1.5">
                  <p className="text-sm font-semibold text-primary text-center">You're on Premium</p>
                  <p className="text-xs text-muted-foreground text-center">
                    {status?.provider === "paypal"  ? "Paid via PayPal"
                   : status?.provider === "stripe"  ? "Paid via credit card (Stripe)"
                   : "Activated via coupon / crypto / admin grant"}
                  </p>
                  <p className="text-[11px] text-muted-foreground/70 text-center border-t border-white/5 pt-1.5 mt-1">
                    You cannot subscribe again while your plan is active.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  {/* ── PayPal (always visible when enabled) ── */}
                  {ppEnabled && paypalConfig && (
                    <div className="rounded-xl overflow-hidden">
                      <PayPalScriptProvider options={{ clientId: paypalConfig.clientId!, vault: true, intent: "subscription" }}>
                        <PayPalButtons
                          style={{ layout: "horizontal", color: "gold", shape: "rect", label: "subscribe", height: 40 }}
                          createSubscription={(_d, actions) => actions.subscription.create({ plan_id: paypalConfig.planId! })}
                          onApprove={(data) => { if (data.subscriptionID) handlePayPalApproval(data.subscriptionID); }}
                          onError={(err) => setError("PayPal error: " + String(err))}
                          onCancel={() => setError("PayPal payment cancelled.")}
                        />
                      </PayPalScriptProvider>
                    </div>
                  )}

                  {/* ── Crypto section ── */}
                  {cryptoEnabled && (
                    <div className="space-y-3">
                      {/* Divider */}
                      {ppEnabled && (
                        <div className="flex items-center gap-3">
                          <div className="flex-1 h-px bg-white/10" />
                          <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">or pay with crypto</span>
                          <div className="flex-1 h-px bg-white/10" />
                        </div>
                      )}

                      {/* Individual coin buttons */}
                      <div className="grid grid-cols-3 gap-2">
                        {cryptoCoins.map(coin => {
                          const m = COIN_META[coin];
                          const isActive = selectedCoin === coin && cryptoPayment;
                          const isLoading = creatingPay && selectedCoin === coin;
                          return (
                            <button
                              key={coin}
                              onClick={() => {
                                if (isActive) {
                                  setCryptoPayment(null);
                                  setSelectedCoin(null);
                                } else {
                                  handleCreateCryptoPayment(coin);
                                }
                                setError(null);
                              }}
                              disabled={creatingPay && selectedCoin !== coin}
                              className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border font-semibold transition-all text-sm
                                ${isActive
                                  ? `${m.bg} ${m.color} ring-2 ring-offset-1 ring-offset-card`
                                  : `${m.bg} ${m.color} hover:opacity-90`}
                                disabled:opacity-40 disabled:cursor-not-allowed`}
                            >
                              {isLoading
                                ? <Loader2 className="w-5 h-5 animate-spin" />
                                : <span className="text-xl">{m.icon}</span>}
                              <span className="text-[11px] font-bold">{coin.toUpperCase()}</span>
                              <span className="text-[10px] opacity-70">{m.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Payment panel for selected coin */}
                      {cryptoPayment && (
                        <CryptoPaymentPanel
                          payment={cryptoPayment}
                          apiBase={apiBase}
                          onConfirmed={handleCryptoConfirmed}
                          onExpired={() => {
                            setCryptoPayment(null);
                            setSelectedCoin(null);
                            setError("Payment expired. Please start a new payment.");
                          }}
                        />
                      )}
                    </div>
                  )}

                  {/* Nothing configured */}
                  {!cryptoEnabled && !ppEnabled && (
                    <div className="rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3 text-center">
                      <p className="text-xs text-muted-foreground">Payment methods not yet configured.</p>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ── Coupon code redemption ──────────────────────────────────── */}
          {!isPremium && (
            <CouponSection
              apiBase={apiBase}
              paypalConfig={paypalConfig}
              cryptoCoins={cryptoCoins}
              onRedeemed={() => window.location.reload()}
            />
          )}

          <p className="text-center text-xs text-muted-foreground">
            Secure payments via Cryptocurrency (BTC / LTC / USDT TRC20) or PayPal. Cancel anytime.
          </p>
        </>
      )}
    </div>
    </ServerLayout>
  );
}

// ── Coupon Section ────────────────────────────────────────────────────────────

const REGULAR_PRICE = 0.10; // USD/mo

function CouponSection({
  apiBase, paypalConfig, cryptoCoins, onRedeemed,
}: {
  apiBase: string;
  paypalConfig: PayPalConfig | null;
  cryptoCoins: CoinType[];
  onRedeemed: () => void;
}) {
  const [code,        setCode]        = useState("");
  const [loading,     setLoading]     = useState(false);
  const [error,       setError]       = useState<string | null>(null);
  const [success,     setSuccess]     = useState<string | null>(null);
  const [validated,   setValidated]   = useState<{ code: string; discountPercent: number; description: string | null } | null>(null);
  const [selectedCoin, setSelectedCoin] = useState<CoinType | null>(null);
  const [cryptoPayment, setCryptoPayment] = useState<CryptoPayment | null>(null);
  const [creatingPay,  setCreatingPay]  = useState(false);

  const discountedPrice = validated
    ? (REGULAR_PRICE * (1 - validated.discountPercent / 100)).toFixed(2)
    : null;

  const ppEnabled = paypalConfig?.enabled && !!paypalConfig.clientId && !!paypalConfig.planId;

  const reset = () => { setValidated(null); setError(null); setCryptoPayment(null); setSelectedCoin(null); };

  // ── Step 1: validate code ──
  const validate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null); setValidated(null);
    const trimCode = code.trim().toUpperCase();
    if (!trimCode) { setError("Enter a coupon code"); return; }
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/api/coupons/validate/${encodeURIComponent(trimCode)}`, { credentials: "include" });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? "Invalid coupon"); return; }
      setValidated({ code: d.code, discountPercent: d.discountPercent, description: d.description ?? null });
    } catch { setError("Network error — try again"); }
    finally { setLoading(false); }
  };

  // ── 100% free: instant redemption ──
  const redeemFree = async () => {
    if (!validated) return;
    setLoading(true); setError(null);
    try {
      const r = await fetch(`${apiBase}/api/coupons/redeem`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: validated.code }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? "Failed to redeem"); return; }
      setSuccess(d.message ?? "Premium activated!");
      setTimeout(onRedeemed, 1800);
    } catch { setError("Network error — try again"); }
    finally { setLoading(false); }
  };

  // ── Partial discount: crypto payment at discounted amount ──
  const handleCryptoWithCoupon = async (coin: CoinType) => {
    if (!validated) return;
    if (selectedCoin === coin && cryptoPayment) {
      setCryptoPayment(null); setSelectedCoin(null); return;
    }
    setError(null); setCreatingPay(true); setSelectedCoin(coin);
    try {
      const r = await fetch(`${apiBase}/api/crypto/create-payment`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coin, planId: "premium", discountPercent: validated.discountPercent }),
      });
      const d = await r.json();
      if (r.status === 401) { setError("Session expired — please refresh"); return; }
      if (!r.ok) { setError(d.error ?? "Failed to create payment"); return; }
      setCryptoPayment(d);
    } catch { setError("Failed to create crypto payment. Try again."); }
    finally { setCreatingPay(false); }
  };

  // ── After crypto confirmed: record coupon then reload ──
  const handleCryptoConfirmed = async () => {
    if (validated) {
      await fetch(`${apiBase}/api/coupons/record-redemption`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: validated.code }),
      }).catch(() => {});
    }
    setSuccess("Crypto payment confirmed! Premium activated.");
    setTimeout(onRedeemed, 1800);
  };

  // ── After PayPal approved with coupon: record coupon then activate ──
  const handlePayPalWithCoupon = async (subscriptionId: string) => {
    setError(null);
    try {
      const r = await fetch(`${apiBase}/api/paypal/subscription-approved`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ subscriptionId }),
      });
      const d = await r.json();
      if (!r.ok) { setError(d.error ?? "PayPal activation failed"); return; }
      if (validated) {
        await fetch(`${apiBase}/api/coupons/record-redemption`, {
          method: "POST", credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: validated.code }),
        }).catch(() => {});
      }
      setSuccess("PayPal subscription activated! Premium is now active.");
      setTimeout(onRedeemed, 1800);
    } catch { setError("PayPal activation failed. Try again."); }
  };

  return (
    <div className="rounded-2xl border border-white/10 bg-card p-5 space-y-3">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
          <Ticket className="w-4 h-4 text-primary" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Have a coupon code?</p>
          <p className="text-xs text-muted-foreground">Enter your code to unlock a discount or free premium.</p>
        </div>
      </div>

      {success ? (
        <div className="rounded-xl border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-400 flex items-center gap-2">
          <Crown className="w-4 h-4 shrink-0" /> {success}
        </div>
      ) : validated ? (
        /* ── Validated coupon state ── */
        <div className="space-y-3">
          {/* Coupon preview card */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-white text-xs bg-white/5 border border-white/10 px-2 py-0.5 rounded-lg">
                  {validated.code}
                </span>
                <span className="text-xs font-bold text-primary">
                  {validated.discountPercent === 100 ? "100% off — Free!" : `${validated.discountPercent}% off`}
                </span>
              </div>
              <button onClick={reset} className="text-xs text-muted-foreground hover:text-white transition-colors">Change</button>
            </div>
            {validated.description && <p className="text-xs text-muted-foreground">{validated.description}</p>}
            {validated.discountPercent < 100 && (
              <div className="flex items-baseline gap-1.5 pt-0.5">
                <span className="text-muted-foreground text-xs line-through">${REGULAR_PRICE.toFixed(2)}/mo</span>
                <span className="text-xl font-black text-white">${discountedPrice}</span>
                <span className="text-xs text-muted-foreground">/mo</span>
                <span className="text-xs text-green-400 font-semibold">Save {validated.discountPercent}%</span>
              </div>
            )}
          </div>

          {validated.discountPercent === 100 ? (
            /* 100% off — instant free */
            <button
              onClick={redeemFree}
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/30 text-sm font-semibold text-primary transition-colors disabled:opacity-50"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Crown className="w-4 h-4" />}
              Activate Free Premium
            </button>
          ) : (
            /* Partial discount — PayPal + Crypto */
            <div className="space-y-4">
              {/* PayPal */}
              {ppEnabled && paypalConfig && (
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">Subscribe via PayPal</p>
                  <div className="rounded-xl overflow-hidden">
                    <PayPalScriptProvider options={{ clientId: paypalConfig.clientId!, vault: true, intent: "subscription" }}>
                      <PayPalButtons
                        style={{ layout: "horizontal", color: "gold", shape: "rect", label: "subscribe", height: 40 }}
                        createSubscription={(_d, actions) => actions.subscription.create({ plan_id: paypalConfig.planId! })}
                        onApprove={(data) => { if (data.subscriptionID) handlePayPalWithCoupon(data.subscriptionID); }}
                        onError={(err) => setError("PayPal error: " + String(err))}
                        onCancel={() => setError("PayPal payment cancelled.")}
                      />
                    </PayPalScriptProvider>
                  </div>
                  <p className="text-[10px] text-muted-foreground/60 text-center">Plan price ($0.10/mo) — coupon recorded</p>
                </div>
              )}

              {/* Divider */}
              {ppEnabled && cryptoCoins.length > 0 && (
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-px bg-white/10" />
                  <span className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">or pay with crypto</span>
                  <div className="flex-1 h-px bg-white/10" />
                </div>
              )}

              {/* Crypto at discounted amount */}
              {cryptoCoins.length > 0 && (
                <div className="space-y-2">
                  {!ppEnabled && <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">Pay with Crypto</p>}
                  <div className="grid grid-cols-3 gap-2">
                    {cryptoCoins.map(coin => {
                      const m = COIN_META[coin];
                      const isActive = selectedCoin === coin && cryptoPayment;
                      const isLoading = creatingPay && selectedCoin === coin;
                      return (
                        <button
                          key={coin}
                          onClick={() => handleCryptoWithCoupon(coin)}
                          disabled={creatingPay && selectedCoin !== coin}
                          className={`flex flex-col items-center gap-1.5 py-3 rounded-xl border font-semibold transition-all text-sm
                            ${isActive ? `${m.bg} ${m.color} ring-2 ring-offset-1 ring-offset-card` : `${m.bg} ${m.color} hover:opacity-90`}
                            disabled:opacity-40 disabled:cursor-not-allowed`}
                        >
                          {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <span className="text-xl">{m.icon}</span>}
                          <span className="text-[11px] font-bold">{coin.toUpperCase()}</span>
                          <span className="text-[10px] opacity-70">${discountedPrice}</span>
                        </button>
                      );
                    })}
                  </div>

                  {cryptoPayment && (
                    <CryptoPaymentPanel
                      payment={cryptoPayment}
                      apiBase={apiBase}
                      onConfirmed={handleCryptoConfirmed}
                      onExpired={() => { setCryptoPayment(null); setSelectedCoin(null); setError("Payment expired. Please start a new payment."); }}
                    />
                  )}
                </div>
              )}

              {!ppEnabled && cryptoCoins.length === 0 && (
                <p className="text-xs text-muted-foreground text-center">No payment methods configured. Contact support.</p>
              )}
            </div>
          )}

          {error && (
            <p className="text-xs text-red-400 flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-red-400 shrink-0" /> {error}
            </p>
          )}
        </div>
      ) : (
        /* ── Code input ── */
        <div className="space-y-2">
          <form onSubmit={validate} className="flex gap-2">
            <input
              value={code}
              onChange={e => { setCode(e.target.value.toUpperCase()); setError(null); }}
              placeholder="ENTER CODE"
              className="flex-1 px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white font-mono placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors uppercase"
            />
            <button
              type="submit"
              disabled={loading || !code.trim()}
              className="px-4 py-2 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/30 text-sm font-semibold text-primary transition-colors disabled:opacity-50 flex items-center gap-1.5"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Apply"}
            </button>
          </form>
          {error && (
            <p className="text-xs text-red-400 flex items-center gap-1.5">
              <span className="w-1 h-1 rounded-full bg-red-400 shrink-0" /> {error}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function PayPalLogo() {
  return (
    <svg viewBox="0 0 101 32" className="h-4 w-auto fill-current" aria-label="PayPal">
      <path d="M 12.237 2.8 L 4.437 2.8 C 3.937 2.8 3.437 3.2 3.337 3.7 L 0.237 23.7 C 0.137 24.1 0.437 24.4 0.837 24.4 L 4.537 24.4 C 5.037 24.4 5.537 24 5.637 23.5 L 6.437 18.1 C 6.537 17.6 6.937 17.2 7.537 17.2 L 10.037 17.2 C 15.137 17.2 18.137 14.7 18.937 9.8 C 19.237 7.7 18.937 6 17.937 4.8 C 16.837 3.5 14.837 2.8 12.237 2.8 Z M 13.137 10.1 C 12.737 12.9 10.537 12.9 8.537 12.9 L 7.337 12.9 L 8.137 7.7 C 8.137 7.4 8.437 7.2 8.737 7.2 L 9.237 7.2 C 10.637 7.2 11.937 7.2 12.637 8 C 13.137 8.4 13.337 9.1 13.137 10.1 Z" />
    </svg>
  );
}
