import { ServerLayout } from "@/components/layout/ServerLayout";
import { useGetGuildStats, useGetGuildTickets } from "@workspace/api-client-react";
import { useParams, Link } from "wouter";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { Inbox, Activity, CheckCircle2, UserCheck, ArrowRight } from "lucide-react";
import { motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";

function CategoryBadge({ category }: { category: string | null }) {
  return (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-purple-500/10 text-purple-300 border border-purple-500/20">
      {category ?? "unknown"}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return status === "open" ? (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
      open
    </span>
  ) : (
    <span className="inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-medium bg-white/5 text-muted-foreground border border-white/8">
      closed
    </span>
  );
}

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
    const key = new Date(t.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric" });
    if (days[key]) {
      if (t.status === "open") days[key]!.open++;
      else days[key]!.closed++;
    }
  }
  return Object.entries(days).map(([name, v]) => ({ name, ...v }));
}

const STAT_CARDS = (stats: any, isLoading: boolean) => [
  { title: "Total Tickets",  value: stats?.totalTickets   ?? 0, icon: Inbox       },
  { title: "Open",           value: stats?.openTickets    ?? 0, icon: Activity    },
  { title: "Closed",         value: stats?.closedTickets  ?? 0, icon: CheckCircle2},
  { title: "Claimed",        value: stats?.claimedTickets ?? 0, icon: UserCheck   },
];

export function ServerDashboard() {
  const { guildId } = useParams();
  if (!guildId) return null;

  const { data: stats, isLoading: isStatsLoading } = useGetGuildStats(guildId);
  const { data: recentData, isLoading: isTicketsLoading } = useGetGuildTickets(guildId, { limit: 20 });

  const chartData   = buildChartData(recentData?.tickets ?? []);
  const recentTickets = recentData?.tickets.slice(0, 6) ?? [];

  return (
    <ServerLayout guildId={guildId}>
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>

        <div className="mb-7">
          <h1 className="text-2xl font-bold text-white mb-1">Dashboard</h1>
          <p className="text-muted-foreground text-sm">Monitor your server's ticket activity at a glance.</p>
        </div>

        {/* ── Stat cards ─────────────────────────────────────── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-7">
          {STAT_CARDS(stats, isStatsLoading).map((s, i) => (
            <div key={i} className="rounded-xl border border-white/8 bg-card p-5 flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wide">{s.title}</span>
                <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                  <s.icon className="w-4 h-4 text-primary" />
                </div>
              </div>
              {isStatsLoading
                ? <div className="h-8 w-14 bg-white/5 rounded animate-pulse" />
                : <span className="text-3xl font-bold text-white">{s.value.toLocaleString()}</span>
              }
            </div>
          ))}
        </div>

        {/* ── Chart + Recent Tickets ──────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">

          {/* Area chart */}
          <div className="lg:col-span-3 rounded-xl border border-white/8 bg-card p-5">
            <h2 className="text-sm font-semibold text-white mb-4">Ticket Activity — 7 Days</h2>
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="purpleGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="hsl(265 84% 60%)" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="hsl(265 84% 60%)" stopOpacity={0}    />
                    </linearGradient>
                    <linearGradient id="grayGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor="hsl(240 5% 55%)" stopOpacity={0.2} />
                      <stop offset="95%" stopColor="hsl(240 5% 55%)" stopOpacity={0}   />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" vertical={false} />
                  <XAxis dataKey="name" stroke="rgba(255,255,255,0.2)" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} />
                  <YAxis stroke="rgba(255,255,255,0.2)" axisLine={false} tickLine={false} tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{ backgroundColor: "hsl(240 6% 8%)", border: "1px solid rgba(255,255,255,0.08)", borderRadius: "10px", fontSize: 12 }}
                    itemStyle={{ color: "rgba(255,255,255,0.8)" }}
                    labelStyle={{ color: "rgba(255,255,255,0.5)", marginBottom: 4 }}
                  />
                  <Area type="monotone" dataKey="open"   stroke="hsl(265 84% 60%)" strokeWidth={2} fill="url(#purpleGrad)" name="Open"   />
                  <Area type="monotone" dataKey="closed" stroke="hsl(240 5% 50%)"  strokeWidth={2} fill="url(#grayGrad)"   name="Closed" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Recent Tickets */}
          <div className="lg:col-span-2 rounded-xl border border-white/8 bg-card overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-5 pt-5 pb-3 border-b border-white/5">
              <div>
                <h2 className="text-sm font-semibold text-white">Recent Tickets</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Latest incoming requests</p>
              </div>
              <Link href={`/servers/${guildId}/tickets`}>
                <div className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center hover:bg-primary/15 hover:text-primary transition-colors cursor-pointer">
                  <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
              </Link>
            </div>

            <div className="divide-y divide-white/[0.04] flex-1">
              {isTicketsLoading
                ? [...Array(5)].map((_, i) => (
                    <div key={i} className="px-5 py-3.5 flex items-center gap-3">
                      <div className="h-3.5 w-20 bg-white/5 rounded animate-pulse" />
                    </div>
                  ))
                : recentTickets.length === 0
                ? <div className="px-5 py-10 text-center text-muted-foreground text-sm">No tickets yet</div>
                : recentTickets.map((ticket) => (
                    <Link key={ticket.id} href={`/servers/${guildId}/tickets/${ticket.id}`}>
                      <div className="px-5 py-3.5 hover:bg-white/[0.025] transition-colors cursor-pointer">
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="text-sm font-semibold text-white truncate max-w-[120px]">{ticket.username}</span>
                          <span className="text-[11px] text-muted-foreground shrink-0">
                            {formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <CategoryBadge category={ticket.panelName} />
                          <StatusBadge   status={ticket.status} />
                        </div>
                      </div>
                    </Link>
                  ))
              }
            </div>
          </div>
        </div>

      </motion.div>
    </ServerLayout>
  );
}
