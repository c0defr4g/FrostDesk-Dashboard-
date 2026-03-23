import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams, useLocation } from "wouter";
import { useGetMe } from "@workspace/api-client-react";
import { LogOut, ExternalLink, User, Server, CreditCard, Crown, Zap } from "lucide-react";
import { useState } from "react";

const BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/\$/, "");

function formatDate(iso: string | null | undefined) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}

export function Account() {
  const { guildId }    = useParams();
  const [, navigate]   = useLocation();
  const { data: user } = useGetMe({ query: { retry: false } });
  const [loggingOut, setLoggingOut] = useState(false);

  if (!guildId) return null;

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await fetch(`${BASE}/api/auth/logout`, { method: "POST", credentials: "include" });
    } catch { /* ignore */ }
    navigate("/");
    window.location.href = "/";
  };

  const avatarUrl = user?.avatarUrl ?? `https://cdn.discordapp.com/embed/avatars/0.png`;

  const u = user as any;
  const isPremium  = u?.plan === "premium";
  const provider   = u?.provider as "stripe" | "paypal" | null;
  const startDate  = u?.subscriptionStart;
  const nextBill   = u?.nextBillingDate;

  return (
    <ServerLayout guildId={guildId}>
      {/* Header */}
      <div className="mb-7">
        <h1 className="text-2xl font-bold text-white mb-1">Account</h1>
        <p className="text-muted-foreground text-sm">Your Discord account linked to this dashboard.</p>
      </div>

      <div className="max-w-lg space-y-4">

        {/* Profile card */}
        <div className="rounded-xl border border-white/8 bg-card overflow-hidden">
          <div className="h-20 bg-gradient-to-br from-primary/30 via-primary/10 to-transparent" />
          <div className="px-6 pb-6">
            <div className="-mt-10 mb-4 flex items-end gap-3">
              <img
                src={avatarUrl}
                alt={user?.username ?? "User"}
                className="w-20 h-20 rounded-full border-4 border-card object-cover"
              />
              {isPremium && (
                <span className="mb-1 inline-flex items-center gap-1.5 rounded-full bg-primary/20 border border-primary/30 px-3 py-1 text-xs font-semibold text-primary">
                  <Crown className="w-3 h-3" />
                  Premium
                </span>
              )}
            </div>
            {user ? (
              <>
                <h2 className="text-xl font-bold text-white">{user.username}</h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Discord User · ID: <code className="text-primary/80 text-xs">{u?.discordId ?? "—"}</code>
                </p>
              </>
            ) : (
              <div className="space-y-2">
                <div className="h-5 w-32 bg-white/10 rounded animate-pulse" />
                <div className="h-4 w-24 bg-white/5 rounded animate-pulse" />
              </div>
            )}
          </div>
        </div>

        {/* Info rows */}
        <div className="rounded-xl border border-white/8 bg-card divide-y divide-white/[0.05]">
          <div className="flex items-center gap-3 px-5 py-4">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <User className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground">Username</p>
              <p className="text-sm text-white font-medium">{user?.username ?? "—"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3 px-5 py-4">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Server className="w-4 h-4 text-primary" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-muted-foreground">Logged in via</p>
              <p className="text-sm text-white font-medium">Discord OAuth2</p>
            </div>
          </div>
        </div>

        {/* Subscription card */}
        <div className={`rounded-xl border overflow-hidden ${isPremium ? "border-primary/30 bg-primary/5" : "border-white/8 bg-card"}`}>
          <div className="px-5 py-4 flex items-center gap-3 border-b border-white/[0.05]">
            <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isPremium ? "bg-primary/20" : "bg-white/5"}`}>
              {isPremium ? <Crown className="w-4 h-4 text-primary" /> : <Zap className="w-4 h-4 text-muted-foreground" />}
            </div>
            <div className="flex-1">
              <p className="text-xs text-muted-foreground">Current Plan</p>
              <p className={`text-sm font-semibold ${isPremium ? "text-primary" : "text-white"}`}>
                {isPremium ? "Premium" : "Free"}
              </p>
            </div>
            <span className={`text-xs px-2.5 py-1 rounded-full font-medium ${isPremium ? "bg-primary/20 text-primary border border-primary/30" : "bg-white/5 text-muted-foreground border border-white/10"}`}>
              {isPremium ? "$0.10/mo" : "$0/mo"}
            </span>
          </div>

          {isPremium && (
            <>
              <div className="flex items-center gap-3 px-5 py-3.5 border-b border-white/[0.05]">
                <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0">
                  <CreditCard className="w-4 h-4 text-muted-foreground" />
                </div>
                <div className="flex-1">
                  <p className="text-xs text-muted-foreground">Payment Method</p>
                  <p className="text-sm text-white font-medium capitalize">
                    {provider === "paypal" ? "PayPal" : provider === "stripe" ? "Credit / Debit Card" : "—"}
                  </p>
                </div>
              </div>

              {startDate && (
                <div className="flex items-center gap-3 px-5 py-3.5 border-b border-white/[0.05]">
                  <div className="w-8 h-8 flex items-center justify-center shrink-0" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">Subscribed Since</p>
                    <p className="text-sm text-white font-medium">{formatDate(startDate)}</p>
                  </div>
                </div>
              )}

              {nextBill && (
                <div className="flex items-center gap-3 px-5 py-3.5 border-b border-white/[0.05]">
                  <div className="w-8 h-8 flex items-center justify-center shrink-0" />
                  <div className="flex-1">
                    <p className="text-xs text-muted-foreground">Next Billing Date</p>
                    <p className="text-sm text-white font-medium">{formatDate(nextBill)}</p>
                  </div>
                </div>
              )}
            </>
          )}

          <button
            onClick={() => navigate(`/servers/${guildId}/subscription`)}
            className={`w-full flex items-center gap-3 px-5 py-3.5 transition-colors text-left ${isPremium ? "hover:bg-primary/10" : "hover:bg-white/5"}`}
          >
            <div className="w-8 h-8 flex items-center justify-center shrink-0" />
            <div className="flex-1">
              <p className={`text-sm font-medium ${isPremium ? "text-primary" : "text-white"}`}>
                {isPremium ? "Manage Subscription" : "Upgrade to Premium"}
              </p>
              <p className="text-xs text-muted-foreground">
                {isPremium ? "Change plan, cancel, or update billing" : "Unlock all features for $0.10/mo"}
              </p>
            </div>
            <ExternalLink className="w-4 h-4 text-muted-foreground shrink-0" />
          </button>
        </div>

        {/* Actions */}
        <div className="rounded-xl border border-white/8 bg-card divide-y divide-white/[0.05]">
          <a
            href="https://discord.com/channels/@me"
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-3 px-5 py-4 hover:bg-white/5 transition-colors"
          >
            <div className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center shrink-0">
              <ExternalLink className="w-4 h-4 text-muted-foreground" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-white font-medium">Open Discord</p>
              <p className="text-xs text-muted-foreground">Go to your Discord account</p>
            </div>
          </a>
          <button
            onClick={handleLogout}
            disabled={loggingOut}
            className="w-full flex items-center gap-3 px-5 py-4 hover:bg-red-500/5 transition-colors text-left"
          >
            <div className="w-8 h-8 rounded-lg bg-red-500/10 flex items-center justify-center shrink-0">
              <LogOut className="w-4 h-4 text-red-400" />
            </div>
            <div className="flex-1">
              <p className="text-sm text-red-400 font-medium">{loggingOut ? "Logging out…" : "Log Out"}</p>
              <p className="text-xs text-muted-foreground">Sign out of your Discord account</p>
            </div>
          </button>
        </div>

      </div>
    </ServerLayout>
  );
}
