import { ServerLayout } from "@/components/layout/ServerLayout";
import { useGetGuildStats, useGetGuildTickets } from "@workspace/api-client-react";
import { useParams, Link } from "wouter";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Inbox, Activity, CheckCircle2, UserCheck, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";

// ─── Badge helpers ─────────────────────────────────────────────────────────────
function CategoryBadge({ category }: { category: string | null }) {
  const cat = (category ?? "").toLowerCase();
  const styles: Record<string, string> = {
    support:     "bg-blue-500/15 text-blue-400 border-blue-500/25",
    "buy rank":  "bg-yellow-500/15 text-yellow-400 border-yellow-500/25",
    purchase:    "bg-yellow-500/15 text-yellow-400 border-yellow-500/25",
    partnership: "bg-purple-500/15 text-purple-400 border-purple-500/25",
    complaint:   "bg-red-500/15 text-red-400 border-red-500/25",
    report:      "bg-red-500/15 text-red-400 border-red-500/25",
  };
  const matched = Object.keys(styles).find((k) => cat.includes(k));
  const cls = matched ? styles[matched]! : "bg-gray-500/15 text-gray-400 border-gray-500/25";
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${cls}`}>
      {category ?? "unknown"}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return status === "open" ? (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border bg-green-500/15 text-green-400 border-green-500/25">
      open
    </span>
  ) : (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border bg-zinc-500/15 text-zinc-400 border-zinc-500/25">
      closed
    </span>
  );
}

// ─── Chart data helpers ────────────────────────────────────────────────────────
function buildChartData(tickets: any[]) {
  const days: Record<string, { open: number; closed: number }> = {};
  const now = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    const key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    days[key] = { open: 0, closed: 0 };
  }
  for (const t of tickets) {
    const d = new Date(t.createdAt);
    const key = d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
    if (days[key]) {
      if (t.status === "open") days[key]!.open++;
      else days[key]!.closed++;
    }
  }
  return Object.entries(days).map(([name, v]) => ({ name, ...v }));
}

export function ServerDashboard() {
  const { guildId } = useParams();
  if (!guildId) return null;

  const { data: stats, isLoading: isStatsLoading } = useGetGuildStats(guildId);
  const { data: recentData, isLoading: isTicketsLoading } = useGetGuildTickets(guildId, { limit: 20 });

  const chartData = buildChartData(recentData?.tickets ?? []);
  const recentTickets = recentData?.tickets.slice(0, 6) ?? [];

  const statCards = [
    { title: "Total Tickets",  value: stats?.totalTickets  ?? 0, icon: Inbox,       color: "text-indigo-400",  bg: "bg-indigo-500/10",  border: "border-indigo-500/20" },
    { title: "Open Tickets",   value: stats?.openTickets   ?? 0, icon: Activity,    color: "text-green-400",   bg: "bg-green-500/10",   border: "border-green-500/20"  },
    { title: "Closed Tickets", value: stats?.closedTickets ?? 0, icon: CheckCircle2,color: "text-zinc-400",    bg: "bg-zinc-500/10",    border: "border-zinc-500/20"   },
    { title: "Claimed",        value: (stats as any)?.claimedTickets ?? 0, icon: UserCheck,  color: "text-orange-400",  bg: "bg-orange-500/10",  border: "border-orange-500/20" },
  ];

  return (
    <ServerLayout guildId={guildId}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-white mb-1">Dashboard Overview</h1>
          <p className="text-muted-foreground text-sm">Monitor your server's ticket activity at a glance.</p>
        </div>

        {/* Stat cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          {statCards.map((s, i) => (
            <div key={i} className={`rounded-2xl border ${s.border} bg-[#0d0f1a] p-5 flex flex-col gap-3`}>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-muted-foreground uppercase tracking-wide">{s.title}</span>
                <div className={`w-8 h-8 rounded-lg ${s.bg} flex items-center justify-center`}>
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                </div>
              </div>
              {isStatsLoading
                ? <div className="h-8 w-16 bg-white/5 rounded animate-pulse" />
                : <span className="text-3xl font-bold text-white">{s.value.toLocaleString()}</span>
              }
            </div>
          ))}
        </div>

        {/* Chart + Recent Tickets */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Area chart */}
          <div className="lg:col-span-3 rounded-2xl border border-white/5 bg-[#0d0f1a] p-6">
            <h2 className="text-sm font-semibold text-white mb-4">Ticket Activity (7 days)</h2>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="openGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.3} />
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="closedGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#71717a" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="#71717a" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="name" stroke="rgba(255,255,255,0.25)" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                  <YAxis stroke="rgba(255,255,255,0.25)" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "#111827", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "8px", fontSize: 12 }}
                    itemStyle={{ color: "rgba(255,255,255,0.8)" }}
                  />
                  <Area type="monotone" dataKey="open" stroke="#6366f1" strokeWidth={2} fill="url(#openGrad)" name="Open" />
                  <Area type="monotone" dataKey="closed" stroke="#71717a" strokeWidth={2} fill="url(#closedGrad)" name="Closed" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Recent Tickets card */}
          <div className="lg:col-span-2 rounded-2xl border border-white/5 bg-[#0d0f1a] overflow-hidden">
            <div className="flex items-center justify-between px-5 pt-5 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Recent Tickets</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Latest incoming requests</p>
              </div>
              <Link href={`/servers/${guildId}/tickets`}>
                <div className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer">
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
              </Link>
            </div>

            <div className="divide-y divide-white/5">
              {isTicketsLoading ? (
                [...Array(5)].map((_, i) => (
                  <div key={i} className="px-5 py-3.5 flex items-center gap-3">
                    <div className="h-3.5 w-20 bg-white/5 rounded animate-pulse" />
                  </div>
                ))
              ) : recentTickets.length === 0 ? (
                <div className="px-5 py-8 text-center text-muted-foreground text-sm">No tickets yet</div>
              ) : (
                recentTickets.map((ticket) => (
                  <Link key={ticket.id} href={`/servers/${guildId}/tickets/${ticket.id}`}>
                    <div className="px-5 py-3.5 hover:bg-white/[0.03] transition-colors cursor-pointer">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-sm font-semibold text-white truncate max-w-[120px]">{ticket.username}</span>
                        <span className="text-[11px] text-muted-foreground bg-white/5 border border-white/8 rounded-full px-2 py-0.5 shrink-0">
                          {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <CategoryBadge category={ticket.panelName} />
                        <StatusBadge status={ticket.status} />
                      </div>
                    </div>
                  </Link>
                ))
              )}
            </div>
          </div>
        </div>
      </motion.div>
    </ServerLayout>
  );
}
