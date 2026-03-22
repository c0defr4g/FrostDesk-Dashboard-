import { useEffect, useState, useCallback } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Loader2, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";

interface LogRow {
  id: string; user_id: string; email: string | null;
  coin: string; amount_usd: string; amount_crypto: string;
  address: string; status: string; tx_hash: string | null;
  created_at: string; expires_at: string; plan_id: string | null;
}

interface LogsResp { logs: LogRow[]; total: number; page: number; pages: number; }

const STATUS_STYLES: Record<string, string> = {
  paid:    "bg-green-500/15 text-green-400 border-green-500/20",
  pending: "bg-yellow-500/15 text-yellow-400 border-yellow-500/20",
  expired: "bg-red-500/15 text-red-400 border-red-500/20",
};

const COIN_ICONS: Record<string, string> = {
  btc: "₿", ltc: "Ł", usdt: "₮", manual: "★",
};

export default function AdminLogs() {
  const apiBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [data,    setData]    = useState<LogsResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [page,    setPage]    = useState(1);

  const load = useCallback(async (pg = 1) => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/logs?page=${pg}`, { credentials: "include" });
      const d = await r.json();
      setData(d);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => { load(1); }, []);

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-white">Payment Logs</h1>
            <p className="text-sm text-muted-foreground">{data?.total ?? 0} total crypto payment records</p>
          </div>
          <button onClick={() => load(page)} className="p-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-colors">
            <RefreshCw className="w-4 h-4 text-muted-foreground" />
          </button>
        </div>

        <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                    {["User", "Coin", "Amount", "Status", "Tx Hash", "Date"].map(h => (
                      <th key={h} className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {data?.logs.map(log => (
                    <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-3">
                        <p className="text-white/80 text-xs">{log.email ?? <span className="italic text-muted-foreground">—</span>}</p>
                        <p className="font-mono text-[10px] text-muted-foreground mt-0.5">{log.user_id.slice(0, 10)}…</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center gap-1 text-orange-400 font-bold text-sm">
                          {COIN_ICONS[log.coin] ?? log.coin} {log.coin.toUpperCase()}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <p className="text-white text-xs font-mono">{log.amount_crypto} {log.coin.toUpperCase()}</p>
                        <p className="text-muted-foreground text-[10px]">${log.amount_usd}</p>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${STATUS_STYLES[log.status] ?? ""}`}>
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono text-[10px] text-muted-foreground">
                        {log.tx_hash ? (
                          <span title={log.tx_hash}>{log.tx_hash.slice(0, 12)}…</span>
                        ) : <span className="italic">—</span>}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                  {!data?.logs.length && (
                    <tr><td colSpan={6} className="px-4 py-12 text-center text-muted-foreground">No logs found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {data && data.pages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">Page {data.page} of {data.pages}</p>
            <div className="flex gap-2">
              <button onClick={() => { const p = page - 1; setPage(p); load(p); }} disabled={page <= 1}
                className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors">
                <ChevronLeft className="w-4 h-4 text-muted-foreground" />
              </button>
              <button onClick={() => { const p = page + 1; setPage(p); load(p); }} disabled={page >= data.pages}
                className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors">
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
