import { useEffect, useState } from "react";
import { withAdminAuth } from "@/components/layout/AdminLayout";
import { Users, Crown, Bitcoin, Server, Loader2, AlertTriangle } from "lucide-react";

interface Stats {
  totalUsers: number; premiumStripe: number; premiumPaypal: number;
  cryptoTotal: number; cryptoPaid: number; cryptoPending: number;
  guilds: number; newUsersWeek: number;
}

function StatCard({ icon: Icon, label, value, sub, color = "primary" }: {
  icon: any; label: string; value: number; sub?: string; color?: string;
}) {
  const c: Record<string, string> = {
    primary: "bg-primary/10 border-primary/20 text-primary",
    green:   "bg-green-500/10 border-green-500/20 text-green-400",
    orange:  "bg-orange-500/10 border-orange-500/20 text-orange-400",
    blue:    "bg-blue-500/10 border-blue-500/20 text-blue-400",
  };
  return (
    <div className="rounded-2xl border border-white/10 bg-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-muted-foreground font-semibold uppercase tracking-wider truncate">{label}</p>
          <p className="text-3xl font-black text-white mt-1">{value}</p>
          {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
        </div>
        <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${c[color] ?? c.primary}`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
    </div>
  );
}

function AdminOverviewPage() {
  const apiBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [stats,   setStats]   = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  useEffect(() => {
    fetch(`${apiBase}/api/admin/stats`, { credentials: "include" })
      .then(r => r.json())
      .then(d => d.error ? setError(d.error) : setStats(d))
      .catch(() => setError("Failed to load stats"))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white">Overview</h1>
        <p className="text-sm text-muted-foreground mt-0.5">FrostPanel system statistics</p>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 flex items-center gap-2 text-sm text-red-400">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : stats ? (
        <>
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            <StatCard icon={Users}  label="Total Users"     value={stats.totalUsers}    sub={`+${stats.newUsersWeek} this week`} color="primary" />
            <StatCard icon={Crown}  label="Premium Stripe"  value={stats.premiumStripe}  color="green"  />
            <StatCard icon={Crown}  label="Premium PayPal"  value={stats.premiumPaypal}  color="blue"   />
            <StatCard icon={Server} label="Servers"         value={stats.guilds}         color="orange" />
          </div>

          <div className="rounded-2xl border border-white/10 bg-card p-5">
            <h2 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <Bitcoin className="w-4 h-4 text-orange-400" /> Crypto Payments
            </h2>
            <div className="grid grid-cols-3 gap-3">
              {[
                { label: "Paid",    value: stats.cryptoPaid,    color: "text-green-400"  },
                { label: "Pending", value: stats.cryptoPending, color: "text-yellow-400" },
                { label: "Total",   value: stats.cryptoTotal,   color: "text-white"      },
              ].map(({ label, value, color }) => (
                <div key={label} className="text-center rounded-xl bg-white/[0.03] border border-white/5 py-4">
                  <p className={`text-2xl font-black ${color}`}>{value}</p>
                  <p className="text-xs text-muted-foreground mt-1">{label}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}

export default withAdminAuth(AdminOverviewPage);
