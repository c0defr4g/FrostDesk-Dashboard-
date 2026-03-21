import { useState, useEffect } from "react";
import { useParams } from "wouter";
import { Check, Zap, Crown, Loader2, Star } from "lucide-react";

interface Price {
  id: string;
  unit_amount: number;
  currency: string;
  recurring: { interval: string } | null;
  active: boolean;
}

interface Product {
  id: string;
  name: string;
  description: string;
  metadata: Record<string, string>;
  prices: Price[];
}

interface SubscriptionStatus {
  subscription: any;
  plan: "free" | "premium";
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

function PlanBadge({ plan }: { plan: "free" | "premium" }) {
  if (plan === "premium") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-primary/20 text-primary border border-primary/30">
        <Crown className="w-3 h-3" /> Premium Active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/10 text-muted-foreground border border-white/10">
      Free Plan
    </span>
  );
}

export default function Subscription() {
  const { guildId } = useParams<{ guildId: string }>();
  const [status, setStatus] = useState<SubscriptionStatus | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [portalLoading, setPortalLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const apiBase = import.meta.env.BASE_URL?.replace(/\/$/, "");

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        const [subRes, prodRes] = await Promise.all([
          fetch(`${apiBase}/api/stripe/subscription`, { credentials: "include" }),
          fetch(`${apiBase}/api/stripe/products-with-prices`, { credentials: "include" }),
        ]);
        if (subRes.ok) setStatus(await subRes.json());
        if (prodRes.ok) {
          const data = await prodRes.json();
          setProducts(data.data ?? []);
        }
      } catch {
        setError("Could not load subscription data. Please try again later.");
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [apiBase]);

  const handleCheckout = async (priceId: string) => {
    setCheckoutLoading(priceId);
    try {
      const res = await fetch(`${apiBase}/api/stripe/checkout`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ priceId }),
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setError(data.error ?? "Failed to start checkout");
    } catch {
      setError("Failed to start checkout. Please try again.");
    } finally {
      setCheckoutLoading(null);
    }
  };

  const handlePortal = async () => {
    setPortalLoading(true);
    try {
      const res = await fetch(`${apiBase}/api/stripe/portal`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (data.url) window.location.href = data.url;
      else setError(data.error ?? "Failed to open billing portal");
    } catch {
      setError("Failed to open billing portal. Please try again.");
    } finally {
      setPortalLoading(false);
    }
  };

  const premiumProduct = products.find(
    (p) => p.name.toLowerCase().includes("premium") || (p.metadata?.tier === "premium"),
  );
  const premiumPrice = premiumProduct?.prices?.find(
    (p) => p.recurring?.interval === "month",
  );

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-8">
      {/* Header */}
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h1 className="text-2xl font-bold text-white">Subscription</h1>
          {status && <PlanBadge plan={status.plan} />}
        </div>
        <p className="text-sm text-muted-foreground">
          Manage your FrostPanel plan and billing.
        </p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      ) : (
        <>
          {/* Current plan info */}
          {status?.plan === "premium" && status.subscription && (
            <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
              <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30">
                    <Crown className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-semibold text-white">Premium Plan</p>
                    <p className="text-xs text-muted-foreground">
                      {status.subscription.cancel_at_period_end
                        ? "Cancels at end of billing period"
                        : "Renews automatically each month"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={handlePortal}
                  disabled={portalLoading}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-white transition-colors disabled:opacity-50"
                >
                  {portalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Manage Billing
                </button>
              </div>
            </div>
          )}

          {/* Plans grid */}
          <div className="grid md:grid-cols-2 gap-5">
            {/* Free Plan */}
            <div className={`relative rounded-2xl border p-6 flex flex-col gap-5 ${
              status?.plan === "free"
                ? "border-white/20 bg-card"
                : "border-white/10 bg-card/50"
            }`}>
              {status?.plan === "free" && (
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
                <p className="text-xs text-muted-foreground">
                  Get started with basic ticketing features.
                </p>
              </div>
              <ul className="space-y-2 flex-1">
                {FREE_FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <Check className="w-4 h-4 text-white/30 mt-0.5 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>
              <button
                disabled
                className="w-full py-2.5 rounded-xl border border-white/10 bg-white/5 text-sm font-medium text-muted-foreground cursor-default"
              >
                {status?.plan === "free" ? "Your Current Plan" : "Free Plan"}
              </button>
            </div>

            {/* Premium Plan */}
            <div className={`relative rounded-2xl border p-6 flex flex-col gap-5 overflow-hidden ${
              status?.plan === "premium"
                ? "border-primary/40 bg-primary/5"
                : "border-primary/30 bg-gradient-to-br from-primary/10 via-primary/5 to-card"
            }`}>
              {/* Glow */}
              <div className="absolute inset-0 pointer-events-none rounded-2xl ring-1 ring-inset ring-primary/20" />

              {status?.plan === "premium" && (
                <span className="absolute top-4 right-4 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-primary/20 text-primary border border-primary/30">
                  Current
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
                      {premiumPrice
                        ? `$${(premiumPrice.unit_amount / 100).toFixed(0)}`
                        : "$5"}
                    </span>
                    <span className="text-sm text-muted-foreground">/month</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">
                  Full power. No limits. Built for serious communities.
                </p>
              </div>

              <ul className="space-y-2 flex-1">
                {PREMIUM_FEATURES.map((f) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-white/80">
                    <Check className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                    {f}
                  </li>
                ))}
              </ul>

              {status?.plan === "premium" ? (
                <button
                  onClick={handlePortal}
                  disabled={portalLoading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/40 text-sm font-semibold text-primary transition-colors disabled:opacity-50"
                >
                  {portalLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                  Manage Subscription
                </button>
              ) : (
                <button
                  onClick={() => premiumPrice && handleCheckout(premiumPrice.id)}
                  disabled={!premiumPrice || !!checkoutLoading}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-sm font-semibold text-white shadow-lg shadow-primary/30 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {checkoutLoading ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Crown className="w-4 h-4" />
                  )}
                  {!premiumPrice ? "Coming Soon" : "Upgrade to Premium — $5/mo"}
                </button>
              )}
            </div>
          </div>

          {/* Payment note */}
          <p className="text-center text-xs text-muted-foreground">
            Secure payments processed by Stripe. We accept Visa, Mastercard, and all major credit cards.
            Cancel anytime from the billing portal.
          </p>
        </>
      )}
    </div>
  );
}
