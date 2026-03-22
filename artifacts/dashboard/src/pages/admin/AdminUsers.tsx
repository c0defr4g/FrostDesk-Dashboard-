import { useEffect, useState, useCallback } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Search, Crown, Loader2, CheckCircle, XCircle, ChevronLeft, ChevronRight, AlertTriangle, RefreshCw } from "lucide-react";

interface UserRow {
  id: string; email: string | null; created_at: string;
  stripe_subscription_id: string | null; paypal_subscription_id: string | null;
  crypto_payment_id: string | null; crypto_status: string | null;
  crypto_coin: string | null; provider: string | null; is_premium: boolean;
}

interface UsersResp { users: UserRow[]; total: number; page: number; pages: number; }

const PROVIDER_COLORS: Record<string, string> = {
  stripe: "text-purple-400 bg-purple-500/10 border-purple-500/20",
  paypal: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  crypto: "text-orange-400 bg-orange-500/10 border-orange-500/20",
  manual: "text-green-400 bg-green-500/10 border-green-500/20",
};

export default function AdminUsers() {
  const apiBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [data,    setData]    = useState<UsersResp | null>(null);
  const [loading, setLoading] = useState(true);
  const [search,  setSearch]  = useState("");
  const [page,    setPage]    = useState(1);
  const [acting,  setActing]  = useState<string | null>(null);
  const [toast,   setToast]   = useState<{ msg: string; ok: boolean } | null>(null);

  const load = useCallback(async (pg = page, q = search) => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/users?page=${pg}&search=${encodeURIComponent(q)}`, { credentials: "include" });
      const d = await r.json();
      setData(d);
    } finally {
      setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => { load(); }, []);

  const doSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    load(1, search);
  };

  const act = async (userId: string, action: 'grant' | 'revoke') => {
    setActing(userId + action);
    try {
      const r = await fetch(`${apiBase}/api/admin/users/${userId}/subscription`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await r.json();
      setToast({ msg: d.message ?? d.error, ok: r.ok });
      if (r.ok) load(page, search);
    } catch {
      setToast({ msg: "Request failed", ok: false });
    } finally {
      setActing(null);
      setTimeout(() => setToast(null), 3000);
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-5">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div>
            <h1 className="text-2xl font-bold text-white">Users</h1>
            <p className="text-sm text-muted-foreground">{data?.total ?? 0} total users</p>
          </div>
          <form onSubmit={doSearch} className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search by ID or email…"
                className="pl-9 pr-4 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 w-64"
              />
            </div>
            <button type="submit" className="px-4 py-2 rounded-xl bg-primary/20 border border-primary/30 text-sm font-semibold text-primary hover:bg-primary/30 transition-colors">
              Search
            </button>
            <button type="button" onClick={() => { setSearch(""); setPage(1); load(1, ""); }} className="p-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-colors">
              <RefreshCw className="w-4 h-4 text-muted-foreground" />
            </button>
          </form>
        </div>

        {toast && (
          <div className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
            toast.ok ? "border-green-500/20 bg-green-500/10 text-green-400" : "border-red-500/20 bg-red-500/10 text-red-400"
          }`}>
            {toast.ok ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {toast.msg}
          </div>
        )}

        <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
          {loading ? (
            <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">User ID</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Email</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Plan</th>
                    <th className="text-left px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Joined</th>
                    <th className="text-right px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.04]">
                  {data?.users.map(u => (
                    <tr key={u.id} className="hover:bg-white/[0.02] transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{u.id}</td>
                      <td className="px-4 py-3 text-white/80">{u.email ?? <span className="text-muted-foreground italic">—</span>}</td>
                      <td className="px-4 py-3">
                        {u.is_premium ? (
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${PROVIDER_COLORS[u.provider ?? ''] ?? PROVIDER_COLORS.manual}`}>
                            <Crown className="w-2.5 h-2.5" /> {u.provider ?? 'manual'}
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border border-white/10 bg-white/5 text-muted-foreground">
                            Free
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">
                        {new Date(u.created_at).toLocaleDateString()}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2 justify-end">
                          {!u.is_premium ? (
                            <button
                              onClick={() => act(u.id, 'grant')}
                              disabled={!!acting}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 text-xs font-semibold text-green-400 transition-colors disabled:opacity-50"
                            >
                              {acting === u.id + 'grant' ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle className="w-3 h-3" />}
                              Grant Premium
                            </button>
                          ) : (
                            <button
                              onClick={() => act(u.id, 'revoke')}
                              disabled={!!acting}
                              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-xs font-semibold text-red-400 transition-colors disabled:opacity-50"
                            >
                              {acting === u.id + 'revoke' ? <Loader2 className="w-3 h-3 animate-spin" /> : <XCircle className="w-3 h-3" />}
                              Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!data?.users.length && (
                    <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground">No users found</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {data && data.pages > 1 && (
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Page {data.page} of {data.pages} — {data.total} results
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => { const p = page - 1; setPage(p); load(p, search); }}
                disabled={page <= 1}
                className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors"
              >
                <ChevronLeft className="w-4 h-4 text-muted-foreground" />
              </button>
              <button
                onClick={() => { const p = page + 1; setPage(p); load(p, search); }}
                disabled={page >= data.pages}
                className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors"
              >
                <ChevronRight className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
