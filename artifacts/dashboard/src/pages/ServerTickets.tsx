import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams, Link } from "wouter";
import { useGetGuildTickets } from "@workspace/api-client-react";
import { useState } from "react";
import { Search, ArrowUpRight } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

const FILTERS = [
  { key: "all",       label: "All"      },
  { key: "open",      label: "Open"     },
  { key: "closed",    label: "Closed"   },
  { key: "claimed",   label: "Claimed"  },
  { key: "unclaimed", label: "Unclaimed"},
];

function CategoryBadge({ category }: { category: string | null }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-purple-500/10 text-purple-300 border border-purple-500/20">
      {category ?? "unknown"}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return status === "open" ? (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
      open
    </span>
  ) : (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-white/5 text-muted-foreground border border-white/8">
      closed
    </span>
  );
}

export function ServerTickets() {
  const { guildId } = useParams();
  const [activeFilter, setActiveFilter] = useState("all");
  const [search, setSearch] = useState("");

  if (!guildId) return null;

  const statusParam = activeFilter === "claimed" || activeFilter === "unclaimed" ? undefined : activeFilter;

  const { data, isLoading } = useGetGuildTickets(guildId, {
    limit: 100,
    status: statusParam as any,
  });

  let tickets = data?.tickets ?? [];
  if (activeFilter === "claimed")   tickets = tickets.filter((t: any) => t.claimedBy);
  if (activeFilter === "unclaimed") tickets = tickets.filter((t: any) => !t.claimedBy);
  if (search) {
    const q = search.toLowerCase();
    tickets = tickets.filter((t: any) =>
      t.username.toLowerCase().includes(q) || String(t.ticketNumber).includes(q)
    );
  }

  return (
    <ServerLayout guildId={guildId}>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-white mb-1">Tickets</h1>
        <p className="text-muted-foreground text-sm">View and manage all support tickets in this server.</p>
      </div>

      {/* Filters + Search */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="flex items-center gap-1 bg-card border border-white/8 rounded-xl p-1 flex-wrap">
          {FILTERS.map(f => (
            <button
              key={f.key}
              onClick={() => setActiveFilter(f.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all duration-150 ${
                activeFilter === f.key
                  ? "bg-primary text-white shadow shadow-primary/20"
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
            className="w-full h-10 pl-9 pr-4 rounded-xl bg-card border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
          />
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/8 bg-card overflow-hidden">
        {/* Header */}
        <div className="hidden sm:grid grid-cols-[44px_1fr_130px_110px_130px_110px_32px] gap-3 px-5 py-3 border-b border-white/5 bg-white/[0.02]">
          {["#", "User", "Category", "Status", "Claimed By", "Opened", ""].map((h, i) => (
            <span key={i} className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60">{h}</span>
          ))}
        </div>

        {isLoading ? (
          <div className="p-5 space-y-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="h-11 bg-white/4 rounded-lg animate-pulse" />
            ))}
          </div>
        ) : tickets.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm">No tickets found</div>
        ) : (
          tickets.map((ticket: any) => (
            <Link key={ticket.id} href={`/servers/${guildId}/tickets/${ticket.id}`}>
              <div className="grid grid-cols-[44px_1fr] sm:grid-cols-[44px_1fr_130px_110px_130px_110px_32px] gap-3 px-5 py-3.5 border-b border-white/[0.04] last:border-0 hover:bg-white/[0.025] transition-colors cursor-pointer items-center">
                <span className="text-xs font-mono text-muted-foreground/60">#{ticket.ticketNumber}</span>
                <span className="text-sm font-medium text-white truncate">{ticket.username}</span>
                <span className="hidden sm:inline-flex"><CategoryBadge category={ticket.panelName} /></span>
                <span className="hidden sm:inline-flex"><StatusBadge   status={ticket.status} /></span>
                <span className="hidden sm:block text-xs text-muted-foreground truncate">{ticket.claimedByUsername ?? "—"}</span>
                <span className="hidden sm:block text-xs text-muted-foreground">{formatDistanceToNow(new Date(ticket.createdAt), { addSuffix: true })}</span>
                <ArrowUpRight className="hidden sm:block w-3.5 h-3.5 text-muted-foreground/30" />
              </div>
            </Link>
          ))
        )}
      </div>

      {tickets.length > 0 && (
        <p className="mt-3 text-xs text-muted-foreground/50 text-right">
          {tickets.length} ticket{tickets.length !== 1 ? "s" : ""} shown
        </p>
      )}
    </ServerLayout>
  );
}
