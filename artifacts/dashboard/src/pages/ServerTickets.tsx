import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams, Link } from "wouter";
import { useGetGuildTickets } from "@workspace/api-client-react";
import { useState } from "react";
import { Search, ArrowUpRight } from "lucide-react";
import { formatDistanceToNow, format } from "date-fns";

const FILTERS = [
  { key: "all",       label: "All" },
  { key: "open",      label: "Open" },
  { key: "closed",    label: "Closed" },
  { key: "claimed",   label: "Claimed" },
  { key: "unclaimed", label: "Unclaimed" },
];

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
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${cls}`}>
      {category ?? "unknown"}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return status === "open" ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border bg-green-500/15 text-green-400 border-green-500/25">open</span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border bg-zinc-500/15 text-zinc-400 border-zinc-500/25">closed</span>
  );
}

export function ServerTickets() {
  const { guildId } = useParams();
  const [activeFilter, setActiveFilter] = useState("all");
  const [search, setSearch] = useState("");

  if (!guildId) return null;

  const statusParam = activeFilter === "claimed" || activeFilter === "unclaimed" ? undefined : activeFilter;
  const claimedParam = activeFilter === "claimed" ? "claimed" : activeFilter === "unclaimed" ? "unclaimed" : undefined;

  const { data, isLoading } = useGetGuildTickets(guildId, {
    limit: 100,
    status: statusParam as any,
  });

  let tickets = data?.tickets ?? [];
  if (activeFilter === "claimed")   tickets = tickets.filter(t => t.claimedBy);
  if (activeFilter === "unclaimed") tickets = tickets.filter(t => !t.claimedBy);
  if (search) {
    const q = search.toLowerCase();
    tickets = tickets.filter(t => t.username.toLowerCase().includes(q) || String(t.ticketNumber).includes(q));
  }

  return (
    <ServerLayout guildId={guildId}>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Tickets</h1>
        <p className="text-muted-foreground text-sm">View and manage all support tickets in this server.</p>
      </div>

      {/* Filters + Search */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="flex items-center gap-1.5 bg-[#0d0f1a] border border-white/5 rounded-xl p-1 flex-wrap">
          {FILTERS.map(f => (
            <button
              key={f.key}
              onClick={() => setActiveFilter(f.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
                activeFilter === f.key
                  ? "bg-primary text-white shadow"
                  : "text-muted-foreground hover:text-white hover:bg-white/5"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search by username or ticket #"
            className="w-full h-10 pl-9 pr-4 rounded-xl bg-[#0d0f1a] border border-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-white/5 bg-[#0d0f1a] overflow-hidden">
        {/* Header */}
        <div className="grid grid-cols-[40px_1fr_120px_120px_130px_110px_36px] gap-3 px-4 py-3 border-b border-white/5 bg-white/[0.02]">
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60">#</span>
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60">User</span>
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60">Category</span>
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60">Status</span>
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60">Claimed By</span>
          <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60">Opened</span>
          <span />
        </div>

        {isLoading ? (
          <div className="p-6 space-y-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-10 bg-white/5 rounded-xl animate-pulse" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">
            No tickets found
          </div>
        ) : (
          tickets.map((ticket) => (
            <Link key={ticket.id} href={`/servers/${guildId}/tickets/${ticket.id}`}>
              <div className="grid grid-cols-[40px_1fr_120px_120px_130px_110px_36px] gap-3 px-4 py-3 border-b border-white/[0.03] hover:bg-white/[0.03] transition-colors cursor-pointer items-center">
                <span className="text-xs font-mono text-muted-foreground">#{ticket.ticketNumber}</span>
                <span className="text-sm font-medium text-white truncate">{ticket.username}</span>
                <CategoryBadge category={ticket.panelName} />
                <StatusBadge status={ticket.status} />
                <span className="text-xs text-muted-foreground truncate">{ticket.claimedByUsername ?? "—"}</span>
                <span className="text-xs text-muted-foreground">{formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-muted-foreground/40" />
              </div>
            </Link>
          ))
        )}
      </div>

      {tickets.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground/60 text-right">{tickets.length} ticket{tickets.length !== 1 ? "s" : ""} shown</p>
      )}
    </ServerLayout>
  );
}
