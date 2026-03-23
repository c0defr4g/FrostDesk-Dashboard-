import { useEffect, useState, useCallback } from "react";
import { withAdminAuth } from "@/components/layout/AdminLayout";
import {
  Search, Crown, Loader2, CheckCircle, ChevronLeft, ChevronRight,
  AlertTriangle, RefreshCw, Ban, ShieldOff, Users, Clock, Plus, X,
} from "lucide-react";

interface UserRow {
  id: string; email: string | null; created_at: string;
  stripe_subscription_id: string | null; paypal_subscription_id: string | null;
  crypto_payment_id: string | null; crypto_status: string | null;
  provider: string | null; is_premium: boolean;
  blacklisted: boolean; blacklist_reason: string | null;
  blacklist_expires_at: string | null;
}
interface UsersResp { users: UserRow[]; total: number; page: number; pages: number; }
type FilterT = 'all' | 'premium' | 'blacklisted';

const PROVIDER_COLORS: Record<string, string> = {
  stripe: "text-purple-400 bg-purple-500/10 border-purple-500/20",
  paypal: "text-blue-400 bg-blue-500/10 border-blue-500/20",
  crypto: "text-orange-400 bg-orange-500/10 border-orange-500/20",
  manual: "text-green-400 bg-green-500/10 border-green-500/20",
};

const DURATIONS = [
  { value: '1h',        label: '1 Hour'    },
  { value: '6h',        label: '6 Hours'   },
  { value: '12h',       label: '12 Hours'  },
  { value: '1d',        label: '1 Day'     },
  { value: '3d',        label: '3 Days'    },
  { value: '7d',        label: '7 Days'    },
  { value: '30d',       label: '30 Days'   },
  { value: 'permanent', label: '♾️ Permanent' },
];

function DurationPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {DURATIONS.map(d => (
        <button key={d.value} type="button" onClick={() => onChange(d.value)}
          className={`py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
            value === d.value
              ? d.value === 'permanent'
                ? "bg-red-500/20 border-red-500/30 text-red-400"
                : "bg-primary/20 border-primary/30 text-primary"
              : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-white"
          }`}>
          {d.label}
        </button>
      ))}
    </div>
  );
}

function AdminUsersPage() {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const [data,      setData]      = useState<UsersResp | null>(null);
  const [loading,   setLoading]   = useState(true);
  const [search,    setSearch]    = useState("");
  const [page,      setPage]      = useState(1);
  const [filter,    setFilter]    = useState<FilterT>('all');
  const [acting,    setActing]    = useState<string | null>(null);
  const [toast,     setToast]     = useState<{ msg: string; ok: boolean } | null>(null);

  // Ban modal (for existing users)
  const [banModal,  setBanModal]  = useState<UserRow | null>(null);
  const [banReason, setBanReason] = useState("");
  const [banDur,    setBanDur]    = useState("permanent");

  // Add by ID panel
  const [addOpen,   setAddOpen]   = useState(false);
  const [addId,     setAddId]     = useState("");
  const [addReason, setAddReason] = useState("");
  const [addDur,    setAddDur]    = useState("permanent");
  const [addErr,    setAddErr]    = useState<string | null>(null);

  // Remove by ID panel
  const [rmOpen,    setRmOpen]    = useState(false);
  const [rmId,      setRmId]      = useState("");
  const [rmErr,     setRmErr]     = useState<string | null>(null);

  // Grant Premium by ID panel
  const [gpOpen,    setGpOpen]    = useState(false);
  const [gpId,      setGpId]      = useState("");
  const [gpErr,     setGpErr]     = useState<string | null>(null);

  const load = useCallback(async (pg = 1, q = "", f: FilterT = 'all') => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/users?page=${pg}&search=${encodeURIComponent(q)}&filter=${f}`, { credentials: "include" });
      const d = await r.json();
      setData(r.ok ? d : { users: [], total: 0, page: 1, pages: 0 });
    } catch { setData({ users: [], total: 0, page: 1, pages: 0 }); }
    finally { setLoading(false); }
  }, [apiBase]);

  useEffect(() => { load(1, "", 'all'); }, []);

  const showToast = (msg: string, ok: boolean) => {
    setToast({ msg, ok }); setTimeout(() => setToast(null), 3500);
  };

  const setF = (f: FilterT) => { setFilter(f); setPage(1); load(1, search, f); };
  const doSearch = (e: React.FormEvent) => { e.preventDefault(); setPage(1); load(1, search, filter); };

  const actSub = async (userId: string, action: 'grant' | 'revoke') => {
    setActing(userId + action);
    try {
      const r = await fetch(`${apiBase}/api/admin/users/${userId}/subscription`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const d = await r.json();
      showToast(d.message ?? d.error, r.ok);
      if (r.ok) load(page, search, filter);
    } catch { showToast("Request failed", false); }
    finally { setActing(null); }
  };

  const actBlacklist = async (user: UserRow, bl: boolean, reason?: string, duration?: string) => {
    setActing(user.id + 'bl');
    try {
      const r = await fetch(`${apiBase}/api/admin/users/${user.id}/blacklist`, {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ blacklisted: bl, reason: reason ?? "", duration: duration ?? "permanent" }),
      });
      const d = await r.json();
      showToast(d.message ?? d.error, r.ok);
      if (r.ok) load(page, search, filter);
    } catch { showToast("Request failed", false); }
    finally { setActing(null); setBanModal(null); setBanReason(""); setBanDur("permanent"); }
  };

  const grantPremiumById = async (e: React.FormEvent) => {
    e.preventDefault();
    setGpErr(null);
    if (!/^\d{17,20}$/.test(gpId.trim())) {
      setGpErr("Invalid Discord User ID — must be 17–20 digits");
      return;
    }
    setActing("gp");
    try {
      const r = await fetch(`${apiBase}/api/admin/premium/grant`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: gpId.trim() }),
      });
      const d = await r.json();
      if (!r.ok) { setGpErr(d.error ?? "Failed"); return; }
      showToast(`Premium granted to ${gpId.trim()} & DM sent`, true);
      setGpOpen(false); setGpId("");
      load(page, search, filter);
    } catch { setGpErr("Network error"); }
    finally { setActing(null); }
  };

  const removeByDiscordId = async (e: React.FormEvent) => {
    e.preventDefault();
    setRmErr(null);
    if (!/^\d{17,20}$/.test(rmId.trim())) {
      setRmErr("Invalid Discord User ID — must be 17–20 digits");
      return;
    }
    setActing("rm");
    try {
      const r = await fetch(`${apiBase}/api/admin/blacklist/remove`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: rmId.trim() }),
      });
      const d = await r.json();
      if (!r.ok) { setRmErr(d.error ?? "Failed"); return; }
      showToast(`Blacklist removed for ${rmId.trim()} & DM sent`, true);
      setRmOpen(false); setRmId("");
      load(page, search, filter);
    } catch { setRmErr("Network error"); }
    finally { setActing(null); }
  };

  const addByDiscordId = async (e: React.FormEvent) => {
    e.preventDefault();
    setAddErr(null);
    if (!/^\d{17,20}$/.test(addId.trim())) {
      setAddErr("Invalid Discord User ID — must be 17–20 digits");
      return;
    }
    setActing("add");
    try {
      const r = await fetch(`${apiBase}/api/admin/blacklist/add`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: addId.trim(), reason: addReason, duration: addDur }),
      });
      const d = await r.json();
      if (!r.ok) { setAddErr(d.error ?? "Failed"); return; }
      showToast(`User ${addId.trim()} blacklisted & DM sent`, true);
      setAddOpen(false); setAddId(""); setAddReason(""); setAddDur("permanent");
      load(page, search, filter);
    } catch { setAddErr("Network error"); }
    finally { setActing(null); }
  };

  const FILTERS: { key: FilterT; label: string; icon: any }[] = [
    { key: 'all',         label: 'All Users',   icon: Users },
    { key: 'premium',     label: 'Premium',     icon: Crown },
    { key: 'blacklisted', label: 'Blacklisted', icon: Ban   },
  ];

  return (
    <div className="space-y-5">

      {/* ── Ban modal ─────────────────────────────────────────────────────── */}
      {banModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-card p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Blacklist User</h3>
              <button onClick={() => setBanModal(null)} className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="rounded-xl bg-white/[0.03] border border-white/5 px-3 py-2 text-xs font-mono text-muted-foreground">
              {banModal.email ?? banModal.id}
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Duration</label>
              <DurationPicker value={banDur} onChange={setBanDur} />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Reason (optional)</label>
              <input value={banReason} onChange={e => setBanReason(e.target.value)}
                placeholder="e.g. Chargeback fraud, abuse…"
                className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
            </div>

            <div className="flex gap-3 pt-1">
              <button onClick={() => { setBanModal(null); setBanReason(""); setBanDur("permanent"); }}
                className="flex-1 py-2 rounded-xl border border-white/10 text-sm text-muted-foreground hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button onClick={() => actBlacklist(banModal, true, banReason, banDur)} disabled={!!acting}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/20 text-sm font-semibold text-red-400 transition-colors disabled:opacity-50">
                {acting === banModal.id + 'bl' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                Blacklist
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Grant Premium by ID panel ─────────────────────────────────────── */}
      {gpOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form onSubmit={grantPremiumById} className="w-full max-w-md rounded-2xl border border-white/10 bg-card p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Grant Premium by Discord ID</h3>
              <button type="button" onClick={() => { setGpOpen(false); setGpErr(null); }}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Discord User ID</label>
              <input value={gpId} onChange={e => setGpId(e.target.value)}
                placeholder="e.g. 123456789012345678"
                className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white font-mono placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
              <p className="text-xs text-muted-foreground mt-1">Right-click the user in Discord → Copy User ID</p>
            </div>

            <div className="rounded-xl border border-primary/10 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
              This will instantly grant <strong className="text-primary">Premium</strong> to the user and send them a DM notification.
            </div>

            {gpErr && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {gpErr}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => { setGpOpen(false); setGpErr(null); }}
                className="flex-1 py-2 rounded-xl border border-white/10 text-sm text-muted-foreground hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button type="submit" disabled={acting === 'gp' || !gpId.trim()}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-primary/15 hover:bg-primary/25 border border-primary/30 text-sm font-semibold text-primary transition-colors disabled:opacity-50">
                {acting === 'gp' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Crown className="w-3.5 h-3.5" />}
                Grant & Send DM
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Remove by ID panel ────────────────────────────────────────────── */}
      {rmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form onSubmit={removeByDiscordId} className="w-full max-w-md rounded-2xl border border-white/10 bg-card p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Remove Blacklist by Discord ID</h3>
              <button type="button" onClick={() => { setRmOpen(false); setRmErr(null); }}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Discord User ID</label>
              <input value={rmId} onChange={e => setRmId(e.target.value)}
                placeholder="e.g. 123456789012345678"
                className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white font-mono placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
              <p className="text-xs text-muted-foreground mt-1">Right-click the user in Discord → Copy User ID</p>
            </div>

            {rmErr && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {rmErr}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => { setRmOpen(false); setRmErr(null); }}
                className="flex-1 py-2 rounded-xl border border-white/10 text-sm text-muted-foreground hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button type="submit" disabled={acting === 'rm' || !rmId.trim()}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-green-500/15 hover:bg-green-500/25 border border-green-500/20 text-sm font-semibold text-green-400 transition-colors disabled:opacity-50">
                {acting === 'rm' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ShieldOff className="w-3.5 h-3.5" />}
                Remove & Send DM
              </button>
            </div>
          </form>
        </div>
      )}

      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form onSubmit={addByDiscordId} className="w-full max-w-md rounded-2xl border border-white/10 bg-card p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Add to Blacklist by Discord ID</h3>
              <button type="button" onClick={() => { setAddOpen(false); setAddErr(null); }}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Discord User ID</label>
              <input value={addId} onChange={e => setAddId(e.target.value)}
                placeholder="e.g. 123456789012345678"
                className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white font-mono placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
              <p className="text-xs text-muted-foreground mt-1">Right-click the user in Discord → Copy User ID</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Duration</label>
              <DurationPicker value={addDur} onChange={setAddDur} />
            </div>

            <div>
              <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Reason (optional)</label>
              <input value={addReason} onChange={e => setAddReason(e.target.value)}
                placeholder="e.g. Chargeback fraud, abuse…"
                className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
            </div>

            {addErr && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {addErr}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => { setAddOpen(false); setAddErr(null); }}
                className="flex-1 py-2 rounded-xl border border-white/10 text-sm text-muted-foreground hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button type="submit" disabled={acting === 'add' || !addId.trim()}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-red-500/15 hover:bg-red-500/25 border border-red-500/20 text-sm font-semibold text-red-400 transition-colors disabled:opacity-50">
                {acting === 'add' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Ban className="w-3.5 h-3.5" />}
                Blacklist & Send DM
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ── Header ────────────────────────────────────────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">Users</h1>
          <p className="text-sm text-muted-foreground">{data?.total ?? 0} {filter !== 'all' ? filter : 'total'} users</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button onClick={() => { setGpOpen(true); setGpErr(null); }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/10 hover:bg-primary/20 border border-primary/30 text-xs font-semibold text-primary transition-colors">
            <Crown className="w-3.5 h-3.5" /> Grant Premium
          </button>
          <button onClick={() => { setRmOpen(true); setRmErr(null); }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 text-xs font-semibold text-green-400 transition-colors">
            <ShieldOff className="w-3.5 h-3.5" /> Remove Blacklist
          </button>
          <button onClick={() => { setAddOpen(true); setAddErr(null); }}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-xs font-semibold text-red-400 transition-colors">
            <Plus className="w-3.5 h-3.5" /> Add to Blacklist
          </button>
          <form onSubmit={doSearch} className="flex gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search…"
                className="w-48 pl-9 pr-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
            </div>
            <button type="submit" className="px-3 py-2 rounded-xl bg-primary/20 border border-primary/30 text-sm font-semibold text-primary hover:bg-primary/30 transition-colors">Go</button>
            <button type="button" onClick={() => { setSearch(""); setPage(1); load(1, "", filter); }} className="p-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-colors">
              <RefreshCw className="w-4 h-4 text-muted-foreground" />
            </button>
          </form>
        </div>
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2">
        {FILTERS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setF(key)}
            className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              filter === key
                ? key === 'blacklisted'
                  ? "bg-red-500/15 border-red-500/30 text-red-400"
                  : "bg-primary/15 border-primary/30 text-primary"
                : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10 hover:text-white"
            }`}>
            <Icon className="w-3.5 h-3.5" /> {label}
          </button>
        ))}
      </div>

      {toast && (
        <div className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
          toast.ok ? "border-green-500/20 bg-green-500/10 text-green-400" : "border-red-500/20 bg-red-500/10 text-red-400"
        }`}>
          {toast.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {toast.msg}
        </div>
      )}

      {/* ── Table ─────────────────────────────────────────────────────────── */}
      <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[680px]">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                  {["User", "Plan", "Status", "Joined", "Actions"].map(h => (
                    <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground ${h === "Actions" ? "text-right" : "text-left"}`}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {(data?.users ?? []).map(u => (
                  <tr key={u.id} className={`hover:bg-white/[0.02] transition-colors ${u.blacklisted ? "bg-red-500/[0.04]" : ""}`}>
                    <td className="px-4 py-3">
                      <p className="text-white/80 text-xs">{u.email ?? <span className="italic text-muted-foreground">No email</span>}</p>
                      <p className="font-mono text-[10px] text-muted-foreground mt-0.5">{u.id}</p>
                      {u.blacklisted && u.blacklist_reason && (
                        <p className="text-[10px] text-red-400/70 mt-0.5 truncate max-w-[180px]" title={u.blacklist_reason}>"{u.blacklist_reason}"</p>
                      )}
                      {u.blacklisted && u.blacklist_expires_at && (
                        <p className="text-[10px] text-orange-400/70 flex items-center gap-1 mt-0.5">
                          <Clock className="w-2.5 h-2.5" /> expires {new Date(u.blacklist_expires_at).toLocaleDateString()}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.is_premium ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${PROVIDER_COLORS[u.provider ?? ''] ?? PROVIDER_COLORS.manual}`}>
                          <Crown className="w-2.5 h-2.5" /> {u.provider ?? 'manual'}
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium border border-white/10 bg-white/5 text-muted-foreground">Free</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {u.blacklisted ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border border-red-500/20 bg-red-500/10 text-red-400">
                          <Ban className="w-2.5 h-2.5" /> {u.blacklist_expires_at ? 'Temp Ban' : 'Perma Ban'}
                        </span>
                      ) : (
                        <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] border border-green-500/10 bg-green-500/5 text-green-400">Active</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(u.created_at).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5 justify-end">
                        {!u.is_premium ? (
                          <button onClick={() => actSub(u.id, 'grant')} disabled={!!acting}
                            className="px-2.5 py-1.5 rounded-lg bg-green-500/10 hover:bg-green-500/20 border border-green-500/20 text-[11px] font-semibold text-green-400 transition-colors disabled:opacity-50">
                            {acting === u.id + 'grant' ? <Loader2 className="w-3 h-3 animate-spin inline" /> : "Grant"}
                          </button>
                        ) : (
                          <button onClick={() => actSub(u.id, 'revoke')} disabled={!!acting}
                            className="px-2.5 py-1.5 rounded-lg bg-orange-500/10 hover:bg-orange-500/20 border border-orange-500/20 text-[11px] font-semibold text-orange-400 transition-colors disabled:opacity-50">
                            {acting === u.id + 'revoke' ? <Loader2 className="w-3 h-3 animate-spin inline" /> : "Revoke"}
                          </button>
                        )}
                        {!u.blacklisted ? (
                          <button onClick={() => { setBanModal(u); setBanReason(""); setBanDur("permanent"); }} disabled={!!acting}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-500/10 hover:bg-red-500/20 border border-red-500/20 text-[11px] font-semibold text-red-400 transition-colors disabled:opacity-50">
                            <Ban className="w-3 h-3" /> Ban
                          </button>
                        ) : (
                          <button onClick={() => actBlacklist(u, false)} disabled={!!acting}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-semibold text-muted-foreground transition-colors disabled:opacity-50">
                            {acting === u.id + 'bl' ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldOff className="w-3 h-3" />}
                            Unban
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!data?.users.length && (
                  <tr><td colSpan={5} className="px-4 py-12 text-center text-muted-foreground text-sm">No users found</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {data && data.pages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-muted-foreground">Page {data.page} of {data.pages} — {data.total} results</p>
          <div className="flex gap-2">
            <button onClick={() => { const p = page - 1; setPage(p); load(p, search, filter); }} disabled={page <= 1}
              className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors">
              <ChevronLeft className="w-4 h-4 text-muted-foreground" />
            </button>
            <button onClick={() => { const p = page + 1; setPage(p); load(p, search, filter); }} disabled={page >= data.pages}
              className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 disabled:opacity-40 transition-colors">
              <ChevronRight className="w-4 h-4 text-muted-foreground" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default withAdminAuth(AdminUsersPage);
