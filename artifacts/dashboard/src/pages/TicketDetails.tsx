import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams, Link, useLocation } from "wouter";
import { useState, useEffect, useCallback } from "react";
import { ArrowLeft, Calendar, Shield, Hash, User, Clock } from "lucide-react";
import { format, formatDistanceToNow } from "date-fns";
import { useToast } from "@/hooks/use-toast";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

function useApiData<T>(url: string) {
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(url, { credentials: "include" });
      if (res.ok) setData(await res.json());
    } finally {
      setIsLoading(false);
    }
  }, [url]);

  useEffect(() => { load(); }, [load]);
  return { data, isLoading, refetch: load };
}

function CategoryBadge({ category }: { category: string | null }) {
  const cat = (category ?? "").toLowerCase();
  const map: Record<string, string> = {
    support:     "bg-blue-500/15 text-blue-400 border-blue-500/25",
    "buy rank":  "bg-yellow-500/15 text-yellow-400 border-yellow-500/25",
    purchase:    "bg-yellow-500/15 text-yellow-400 border-yellow-500/25",
    partnership: "bg-purple-500/15 text-purple-400 border-purple-500/25",
    complaint:   "bg-red-500/15 text-red-400 border-red-500/25",
    report:      "bg-red-500/15 text-red-400 border-red-500/25",
  };
  const matched = Object.keys(map).find((k) => cat.includes(k));
  const cls = matched ? map[matched]! : "bg-gray-500/15 text-gray-400 border-gray-500/25";
  return (
    <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${cls}`}>
      {category ?? "unknown"}
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  return status === "open"
    ? <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border bg-green-500/15 text-green-400 border-green-500/25">open</span>
    : <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border bg-zinc-500/15 text-zinc-400 border-zinc-500/25">closed</span>;
}

function MetaRow({ icon: Icon, label, value }: { icon: any; label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start gap-3 py-3 border-b border-white/[0.04] last:border-0">
      <Icon className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60 mb-0.5">{label}</p>
        <p className="text-sm text-white break-all">{value}</p>
      </div>
    </div>
  );
}

const LOG_ICONS: Record<string, string> = {
  opened: "🎫", closed: "🔒", reopened: "🔓", claimed: "👤", unclaimed: "❌", deleted: "🗑️",
};

type Ticket = {
  id: number; guildId: string; channelId: string; userId: string; username: string;
  panelName: string | null; status: string; ticketNumber: number;
  claimedBy: string | null; claimedByUsername: string | null;
  closedBy: string | null; closedReason: string | null;
  createdAt: string; closedAt: string | null;
};
type TicketLog = { id: number; action: string; actorUsername: string; note: string | null; createdAt: string };

export function TicketDetails() {
  const { guildId, ticketId } = useParams();
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const { data: ticket, isLoading, refetch } = useApiData<Ticket>(`${BASE}/api/guilds/${guildId}/tickets/${ticketId}`);
  const { data: logs, refetch: refetchLogs } = useApiData<TicketLog[]>(`${BASE}/api/guilds/${guildId}/tickets/${ticketId}/logs`);

  if (!guildId || !ticketId) return null;

  const performAction = async (action: string, note?: string) => {
    setActionLoading(action);
    try {
      const res = await fetch(`${BASE}/api/guilds/${guildId}/tickets/${ticketId}/actions`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ action, reason: note }),
      });
      const result = await res.json();
      if (!res.ok) throw new Error(result.error ?? "Action failed");
      toast({ title: `Done`, description: `Ticket ${action}d successfully.` });
      if (result.deleted) navigate(`/servers/${guildId}/tickets`);
      else { refetch(); refetchLogs(); }
    } catch (e: any) {
      toast({ title: "Error", description: e.message, variant: "destructive" });
    } finally {
      setActionLoading(null);
    }
  };

  if (isLoading) {
    return (
      <ServerLayout guildId={guildId}>
        <div className="space-y-4 animate-pulse max-w-5xl">
          <div className="h-5 w-32 bg-white/5 rounded" />
          <div className="h-14 w-64 bg-white/5 rounded-2xl" />
          <div className="grid grid-cols-3 gap-5">
            <div className="col-span-2 h-72 bg-white/5 rounded-2xl" />
            <div className="h-72 bg-white/5 rounded-2xl" />
          </div>
        </div>
      </ServerLayout>
    );
  }

  if (!ticket) {
    return (
      <ServerLayout guildId={guildId}>
        <div className="text-center py-20 text-muted-foreground">Ticket not found.</div>
      </ServerLayout>
    );
  }

  return (
    <ServerLayout guildId={guildId}>
      {/* Back */}
      <Link href={`/servers/${guildId}/tickets`}>
        <div className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-white transition-colors cursor-pointer mb-5 group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          Back to Tickets
        </div>
      </Link>

      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-white mb-2.5">
          Ticket <span className="text-muted-foreground font-normal">#{ticket.ticketNumber}</span>
        </h1>
        <div className="flex items-center gap-2 flex-wrap">
          <CategoryBadge category={ticket.panelName} />
          <StatusBadge status={ticket.status} />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Left */}
        <div className="lg:col-span-2 space-y-5">
          {/* User Info */}
          <div className="rounded-2xl border border-white/5 bg-[#0d0f1a] p-5">
            <div className="flex items-center gap-2.5 mb-4 pb-4 border-b border-white/[0.05]">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <User className="w-4 h-4 text-primary" />
              </div>
              <h2 className="font-semibold text-white">User Information</h2>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60 mb-1.5">Username</label>
                <div className="inline-block bg-[#080a14] border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white font-mono">
                  {ticket.username}
                </div>
              </div>
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-semibold text-muted-foreground/60 mb-1.5">User ID</label>
                <div className="inline-block bg-[#080a14] border border-white/[0.06] rounded-xl px-3 py-2 text-sm text-white font-mono break-all">
                  {ticket.userId}
                </div>
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="rounded-2xl border border-white/5 bg-[#0d0f1a] p-5">
            <h2 className="font-semibold text-white mb-4 pb-4 border-b border-white/[0.05]">Actions</h2>
            <div className="flex flex-wrap gap-2.5">
              <button onClick={() => performAction("claim")} disabled={!!actionLoading || !!ticket.claimedBy}
                className="px-4 py-2 text-sm font-medium rounded-xl bg-orange-500/15 text-orange-400 border border-orange-500/25 hover:bg-orange-500/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                {actionLoading === "claim" ? "…" : "👤 Claim"}
              </button>
              <button onClick={() => performAction("unclaim")} disabled={!!actionLoading || !ticket.claimedBy}
                className="px-4 py-2 text-sm font-medium rounded-xl bg-zinc-500/15 text-zinc-400 border border-zinc-500/25 hover:bg-zinc-500/25 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                {actionLoading === "unclaim" ? "…" : "❌ Unclaim"}
              </button>
              {ticket.status === "open" ? (
                <button onClick={() => performAction("close")} disabled={!!actionLoading}
                  className="px-4 py-2 text-sm font-medium rounded-xl bg-red-500/15 text-red-400 border border-red-500/25 hover:bg-red-500/25 transition-colors disabled:opacity-40">
                  {actionLoading === "close" ? "…" : "🔒 Close"}
                </button>
              ) : (
                <button onClick={() => performAction("reopen")} disabled={!!actionLoading}
                  className="px-4 py-2 text-sm font-medium rounded-xl bg-green-500/15 text-green-400 border border-green-500/25 hover:bg-green-500/25 transition-colors disabled:opacity-40">
                  {actionLoading === "reopen" ? "…" : "🔓 Reopen"}
                </button>
              )}
              <button
                onClick={() => { if (confirm("Delete this ticket permanently?")) performAction("delete"); }}
                disabled={!!actionLoading}
                className="px-4 py-2 text-sm font-medium rounded-xl bg-red-900/20 text-red-500 border border-red-900/30 hover:bg-red-900/30 transition-colors disabled:opacity-40">
                {actionLoading === "delete" ? "…" : "🗑️ Delete"}
              </button>
            </div>
          </div>

          {/* Timeline */}
          <div className="rounded-2xl border border-white/5 bg-[#0d0f1a] p-5">
            <h2 className="font-semibold text-white mb-4 pb-4 border-b border-white/[0.05]">Timeline</h2>
            <div>
              {/* Opened */}
              <div className="flex gap-3 pb-4 border-b border-white/[0.03]">
                <div className="w-7 h-7 rounded-lg bg-indigo-500/10 flex items-center justify-center text-sm shrink-0">🎫</div>
                <div>
                  <p className="text-sm text-white font-medium">Ticket Opened</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{ticket.username} opened the ticket</p>
                  <p className="text-[11px] text-muted-foreground/50 mt-1">{format(new Date(ticket.createdAt), "MMM d, yyyy 'at' h:mm a")}</p>
                </div>
              </div>
              {(logs ?? []).map((log) => (
                <div key={log.id} className="flex gap-3 py-4 border-b border-white/[0.03] last:border-0">
                  <div className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center text-sm shrink-0">
                    {LOG_ICONS[log.action] ?? "📌"}
                  </div>
                  <div>
                    <p className="text-sm text-white font-medium capitalize">Ticket {log.action}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">by {log.actorUsername}</p>
                    {log.note && <p className="text-xs text-muted-foreground/70 mt-0.5 italic">"{log.note}"</p>}
                    <p className="text-[11px] text-muted-foreground/50 mt-1">{format(new Date(log.createdAt), "MMM d, yyyy 'at' h:mm a")}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right — Metadata */}
        <div className="space-y-5">
          <div className="rounded-2xl border border-white/5 bg-[#0d0f1a] p-5">
            <h2 className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 mb-1">Metadata</h2>
            <MetaRow icon={Calendar} label="Opened On"
              value={format(new Date(ticket.createdAt), "MMMM do, yyyy 'at' h:mm a")} />
            {ticket.closedAt && (
              <MetaRow icon={Clock} label="Closed On"
                value={format(new Date(ticket.closedAt), "MMMM do, yyyy 'at' h:mm a")} />
            )}
            <MetaRow icon={Shield} label="Claimed By"
              value={ticket.claimedByUsername
                ? <span>{ticket.claimedByUsername}</span>
                : <span className="italic text-muted-foreground">Not claimed</span>
              }
            />
            <MetaRow icon={Hash} label="Discord Channel ID"
              value={<span className="font-mono text-xs">{ticket.channelId}</span>} />
            <MetaRow icon={Hash} label="Guild ID"
              value={<span className="font-mono text-xs">{ticket.guildId}</span>} />
          </div>

          <div className="rounded-2xl border border-white/5 bg-[#0d0f1a] p-5">
            <h2 className="font-semibold text-white mb-3 text-sm">Transcript</h2>
            <a
              href={`${BASE}/api/guilds/${guildId}/transcripts?ticketId=${ticketId}`}
              target="_blank" rel="noreferrer"
              className="block w-full text-center px-4 py-2.5 rounded-xl bg-primary/15 text-primary border border-primary/25 text-sm font-medium hover:bg-primary/25 transition-colors"
            >
              View Transcript
            </a>
          </div>
        </div>
      </div>
    </ServerLayout>
  );
}
