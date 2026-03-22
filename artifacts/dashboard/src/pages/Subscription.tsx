import { useState, useEffect } from "react";
import { useParams, useLocation } from "wouter";
import { PayPalScriptProvider, PayPalButtons } from "@paypal/react-paypal-js";
import { Check, Zap, Crown, Loader2, Star, CreditCard, LogIn } from "lucide-react";
import { ServerLayout } from "@/components/layout/ServerLayout";

interface Price {
  id: string;
  unit_amount: number;
  currency: string;
  recurring: { interval: string } | null;
}

interface StripeProduct {
  id: string;
  name: string;
  metadata: Record<string, string>;
  prices: Price[];
}

interface SubStatus {
  plan: "free" | "premium";
  provider: "stripe" | "paypal" | null;
  subscription: any;
}

interface PayPalConfig {
  clientId: string | null;
  planId:   string | null;
  enabled:  boolean;
}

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

const PENDING_KEY = "frostpanel_pending_paypal_sub";

export default function Subscription() {
  const { guildId } = useParams<{ guildId: string }>();
  const [, navigate]  = useLocation();
  const apiBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

  const [status,          setStatus]          = useState<SubStatus | null>(null);
  const [stripeProducts,  setStripeProducts]  = useState<StripeProduct[]>([]);
  const [paypalConfig,    setPaypalConfig]    = useState<PayPalConfig | null>(null);
  const [loading,         setLoading]         = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [portalLoading,   setPortalLoading]   = useState(false);
  const [paymentMode,     setPaymentMode]     = useState<"stripe" | "paypal">("stripe");
  const [error,           setError]           = useState<string | null>(null);
  const [success,         setSuccess]         = useState<string | null>(null);
  const [sessionExpired,  setSessionExpired]  = useState(false);

  const activatePayPalSub = async (subscriptionId: string): Promise<boolean> => {
    const res  = await fetch(`${apiBase}/api/paypal/subscription-approved`, {
      method: "POST", credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ subscriptionId }),
    });
    const data = await res.json();
    if (res.status === 401) {
      // Session expired — save sub ID and ask user to log in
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
        const [stripeSubRes, paypalSubRes, prodRes, ppConfigRes] = await Promise.all([
          fetch(`${apiBase}/api/stripe/subscription`,        { credentials: "include" }),
          fetch(`${apiBase}/api/paypal/subscription`,        { credentials: "include" }),
          fetch(`${apiBase}/api/stripe/products-with-prices`,{ credentials: "include" }),
          fetch(`${apiBase}/api/paypal/config`,              { credentials: "include" }),
        ]);

        const [stripeSub, paypalSub, products, ppConfig] = await Promise.all([
          stripeSubRes.ok ? stripeSubRes.json() : null,
          paypalSubRes.ok ? paypalSubRes.json() : null,
          prodRes.ok      ? prodRes.json()      : null,
          ppConfigRes.ok  ? ppConfigRes.json()  : null,
        ]);

        if (ppConfig) setPaypalConfig(ppConfig);

        if (paypalSub?.plan === "premium") {
          setStatus({ plan: "premium", provider: "paypal", subscription: paypalSub.subscription });
        } else if (stripeSub?.plan === "premium") {
          setStatus({ plan: "premium", provider: "stripe", subscription: stripeSub.subscription });
        } else {
          setStatus({ plan: "free", provider: null, subscription: null });

          // Check for a pending PayPal sub from before a session expiry
          const pendingSub = sessionStorage.getItem(PENDING_KEY);
          if (pendingSub && stripeSubRes.status !== 401) {
            await activatePayPalSub(pendingSub);
          }
        }

        if (products?.data) setStripeProducts(products.data);
      } catch {
        setError("Could not load subscription info. Please try again.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [apiBase]);

  const premiumProduct  = stripeProducts.find(p => p.name.toLowerCase().includes("premium") || p.metadata?.tier === "premium");
  const premiumPrice    = premiumProduct?.prices?.find(p => p.recurring?.interval === "month");

  const handleStripeCheckout = async () => {
    if (!premiumPrice) return;
    setCheckoutLoading(true);
    setError(null);
    try {
      const res  = await fetch(`${apiBase}/api/stripe/checkout`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceId: premiumPrice.id }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setError(data.error ?? "Failed to start checkout");
    } catch {
      setError("Checkout failed. Please try again.");
    } finally {
      setCheckoutLoading(false);
    }
  };

  const handleStripePortal = async () => {
    setPortalLoading(true); setError(null);
    try {
      const res  = await fetch(`${apiBase}/api/stripe/portal`, { method: "POST", credentials: "include" });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setError(data.error ?? "Failed to open billing portal");
    } catch {
      setError("Failed to open billing portal.");
    } finally {
      setPortalLoading(false);
    }
  };

  const handlePayPalApproval = async (subscriptionId: string) => {
    setError(null);
    await activatePayPalSub(subscriptionId);
  };

  const handlePayPalCancel = async () => {
    setPortalLoading(true); setError(null);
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
      setError("Failed to cancel PayPal subscription.");
    } finally {
      setPortalLoading(false);
    }
  };

  const handleLogin = () => {
    window.location.href = `${apiBase}/api/auth/discord`;
  };

  const isPremium     = status?.plan === "premium";
  const isPayPalPro   = isPremium && status?.provider === "paypal";
  const isStripePro   = isPremium && status?.provider === "stripe";
  const ppEnabled     = paypalConfig?.enabled && !!paypalConfig.clientId && !!paypalConfig.planId;

  const formatPrice = (amount: number) =>
    `$${amount / 100 % 1 === 0 ? (amount / 100).toFixed(0) : (amount / 100).toFixed(2)}`;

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

      {/* Session expired — pending PayPal activation */}
      {sessionExpired && (
        <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-5 py-4 space-y-3">
          <p className="text-sm font-semibold text-yellow-400">Payment received — please log in to activate</p>
          <p className="text-xs text-yellow-400/80">
            Your PayPal payment was successful. Your session expired during checkout. Log in again and your Premium subscription will activate automatically.
          </p>
          <button
            onClick={handleLogin}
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
          {/* Active plan banner */}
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
                      via {status?.provider === "paypal" ? "PayPal" : "Stripe / Credit card"}
                    </p>
                  </div>
                </div>
                <div className="flex gap-2">
                  {isStripePro && (
                    <button
                      onClick={handleStripePortal}
                      disabled={portalLoading}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-white transition-colors disabled:opacity-50"
                    >
                      {portalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      Manage Billing
                    </button>
                  )}
                  {isPayPalPro && (
                    <button
                      onClick={handlePayPalCancel}
                      disabled={portalLoading}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-sm font-medium text-red-400 transition-colors disabled:opacity-50"
                    >
                      {portalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      Cancel PayPal Sub
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Plans grid */}
          <div className="grid md:grid-cols-2 gap-5">
            {/* Free */}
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

            {/* Premium */}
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
                    <span className="text-3xl font-black text-white">
                      {premiumPrice ? formatPrice(premiumPrice.unit_amount) : "$0.10"}
                    </span>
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
                <div className="rounded-xl border border-primary/20 bg-primary/10 px-4 py-3 text-center">
                  <p className="text-sm font-semibold text-primary">You're on Premium</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Paid via {status?.provider === "paypal" ? "PayPal" : "credit card (Stripe)"}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Payment method tabs */}
                  <div className="flex gap-2">
                    <button
                      onClick={() => setPaymentMode("stripe")}
                      className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                        paymentMode === "stripe"
                          ? "bg-primary text-white border-primary shadow-lg shadow-primary/20"
                          : "bg-white/5 text-muted-foreground border-white/10 hover:bg-white/10"
                      }`}
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Visa / Card
                    </button>
                    {ppEnabled && (
                      <button
                        onClick={() => setPaymentMode("paypal")}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-lg text-xs font-semibold border transition-all ${
                          paymentMode === "paypal"
                            ? "bg-[#003087] text-white border-[#003087]"
                            : "bg-white/5 text-muted-foreground border-white/10 hover:bg-white/10"
                        }`}
                      >
                        <PayPalLogo /> PayPal
                      </button>
                    )}
                  </div>

                  {/* Stripe checkout button */}
                  {paymentMode === "stripe" && (
                    <button
                      onClick={handleStripeCheckout}
                      disabled={!premiumPrice || checkoutLoading}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-sm font-semibold text-white shadow-lg shadow-primary/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {checkoutLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                      {!premiumPrice ? "Loading..." : `Pay ${formatPrice(premiumPrice.unit_amount)}/mo with Card`}
                    </button>
                  )}

                  {/* PayPal subscription button */}
                  {paymentMode === "paypal" && ppEnabled && paypalConfig && (
                    <div className="rounded-xl overflow-hidden">
                      <PayPalScriptProvider
                        options={{
                          clientId: paypalConfig.clientId!,
                          vault: true,
                          intent: "subscription",
                        }}
                      >
                        <PayPalButtons
                          style={{ layout: "horizontal", color: "gold", shape: "rect", label: "subscribe", height: 40 }}
                          createSubscription={(_data, actions) =>
                            actions.subscription.create({ plan_id: paypalConfig.planId! })
                          }
                          onApprove={(data) => {
                            if (data.subscriptionID) handlePayPalApproval(data.subscriptionID);
                          }}
                          onError={(err) => setError("PayPal error: " + String(err))}
                          onCancel={() => setError("PayPal payment cancelled.")}
                        />
                      </PayPalScriptProvider>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <p className="text-center text-xs text-muted-foreground">
            Secure payments via Stripe (Visa, Mastercard, all major cards) or PayPal. Cancel anytime.
          </p>
        </>
      )}
    </div>
    </ServerLayout>
  );
}

function PayPalLogo() {
  return (
    <svg viewBox="0 0 101 32" className="h-4 w-auto fill-current" aria-label="PayPal">
      <path d="M 12.237 2.8 L 4.437 2.8 C 3.937 2.8 3.437 3.2 3.337 3.7 L 0.237 23.7 C 0.137 24.1 0.437 24.4 0.837 24.4 L 4.537 24.4 C 5.037 24.4 5.537 24 5.637 23.5 L 6.437 18.1 C 6.537 17.6 6.937 17.2 7.537 17.2 L 10.037 17.2 C 15.137 17.2 18.137 14.7 18.937 9.8 C 19.237 7.7 18.937 6 17.937 4.8 C 16.837 3.5 14.837 2.8 12.237 2.8 Z M 13.137 10.1 C 12.737 12.9 10.537 12.9 8.537 12.9 L 7.337 12.9 L 8.137 7.7 C 8.137 7.4 8.437 7.2 8.737 7.2 L 9.237 7.2 C 10.637 7.2 11.937 7.2 12.637 8 C 13.137 8.4 13.337 9.1 13.137 10.1 Z" />
    </svg>
  );
}
