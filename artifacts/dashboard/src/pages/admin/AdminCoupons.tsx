import { useEffect, useState, useCallback } from "react";
import { withAdminAuth } from "@/components/layout/AdminLayout";
import {
  Plus, Trash2, Loader2, CheckCircle, AlertTriangle, RefreshCw,
  ToggleLeft, ToggleRight, Ticket, X, Calendar, Users, Percent,
} from "lucide-react";

interface Coupon {
  code: string;
  description: string | null;
  max_uses: number | null;
  used_count: number;
  expires_at: string | null;
  active: boolean;
  created_at: string;
  discount_percent: number;
}

function AdminCouponsPage() {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const [coupons,  setCoupons]  = useState<Coupon[]>([]);
  const [loading,  setLoading]  = useState(true);
  const [acting,   setActing]   = useState<string | null>(null);
  const [toast,    setToast]    = useState<{ msg: string; ok: boolean } | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [code,            setCode]            = useState("");
  const [description,     setDescription]     = useState("");
  const [maxUses,         setMaxUses]         = useState<string>("");
  const [expiresAt,       setExpiresAt]       = useState("");
  const [discountPercent, setDiscountPercent] = useState<string>("100");
  const [formErr,         setFormErr]         = useState<string | null>(null);

  const showToast = (msg: string, ok: boolean) => {
    setToast({ msg, ok }); setTimeout(() => setToast(null), 3500);
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/coupons`, { credentials: "include" });
      const d = await r.json();
      setCoupons(r.ok ? (d.coupons ?? []) : []);
    } catch { setCoupons([]); }
    finally { setLoading(false); }
  }, [apiBase]);

  useEffect(() => { load(); }, [load]);

  const openForm = () => {
    setCode(""); setDescription(""); setMaxUses("");
    setExpiresAt(""); setDiscountPercent("100"); setFormErr(null);
    setShowForm(true);
  };

  const createCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    const trimCode = code.trim().toUpperCase();
    if (!trimCode) { setFormErr("Code is required"); return; }
    if (!/^[A-Z0-9_-]{3,32}$/.test(trimCode)) { setFormErr("Code must be 3–32 chars: letters, numbers, _ -"); return; }
    const dp = Number(discountPercent);
    if (isNaN(dp) || dp < 1 || dp > 100) { setFormErr("Discount must be between 1% and 100%"); return; }

    setActing("create");
    try {
      const r = await fetch(`${apiBase}/api/admin/coupons`, {
        method: "POST", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: trimCode,
          description: description.trim() || null,
          maxUses: maxUses ? Number(maxUses) : null,
          expiresAt: expiresAt || null,
          discountPercent: dp,
        }),
      });
      const d = await r.json();
      if (!r.ok) { setFormErr(d.error ?? "Failed"); return; }
      showToast(d.message, true);
      setShowForm(false);
      load();
    } catch { setFormErr("Network error"); }
    finally { setActing(null); }
  };

  const deleteCoupon = async (coupon: Coupon) => {
    if (!confirm(`Delete coupon "${coupon.code}"? This cannot be undone.`)) return;
    setActing("del-" + coupon.code);
    try {
      const r = await fetch(`${apiBase}/api/admin/coupons/${coupon.code}`, {
        method: "DELETE", credentials: "include",
      });
      const d = await r.json();
      showToast(d.message ?? d.error, r.ok);
      if (r.ok) load();
    } catch { showToast("Request failed", false); }
    finally { setActing(null); }
  };

  const toggleCoupon = async (coupon: Coupon) => {
    setActing("tog-" + coupon.code);
    try {
      const r = await fetch(`${apiBase}/api/admin/coupons/${coupon.code}/toggle`, {
        method: "PATCH", credentials: "include",
      });
      const d = await r.json();
      showToast(d.message ?? d.error, r.ok);
      if (r.ok) load();
    } catch { showToast("Request failed", false); }
    finally { setActing(null); }
  };

  const usagePercent = (c: Coupon) => {
    if (!c.max_uses) return null;
    return Math.round((c.used_count / c.max_uses) * 100);
  };

  const isExpired = (c: Coupon) => c.expires_at && new Date(c.expires_at) < new Date();

  const discountLabel = (dp: number) => {
    if (dp === 100) return { text: "Free", cls: "border-primary/30 bg-primary/10 text-primary" };
    if (dp >= 50)   return { text: `${dp}% off`, cls: "border-orange-500/30 bg-orange-500/10 text-orange-400" };
    return { text: `${dp}% off`, cls: "border-yellow-500/30 bg-yellow-500/10 text-yellow-400" };
  };

  return (
    <div className="space-y-5">

      {/* Create coupon modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <form onSubmit={createCoupon} className="w-full max-w-md rounded-2xl border border-white/10 bg-card p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white">Create Coupon Code</h3>
              <button type="button" onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors">
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Code *</label>
                <input value={code} onChange={e => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. FROST2025, VIP-ACCESS"
                  className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white font-mono placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
                <p className="text-xs text-muted-foreground mt-1">Letters, numbers, underscore, dash — auto-uppercased</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Description (optional)</label>
                <input value={description} onChange={e => setDescription(e.target.value)}
                  placeholder="e.g. Beta tester reward, Friend invite…"
                  className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
              </div>

              {/* Discount percent */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">
                  Discount Percentage *
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="range" min={1} max={100} step={1}
                    value={discountPercent}
                    onChange={e => setDiscountPercent(e.target.value)}
                    className="flex-1 accent-primary h-1.5"
                  />
                  <div className="flex items-center gap-1 min-w-[70px] px-2.5 py-1.5 rounded-xl border border-white/10 bg-white/5">
                    <input
                      type="number" min={1} max={100} value={discountPercent}
                      onChange={e => setDiscountPercent(e.target.value)}
                      className="w-9 bg-transparent text-sm font-bold text-white focus:outline-none text-center"
                    />
                    <span className="text-xs text-muted-foreground">%</span>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  {Number(discountPercent) === 100
                    ? "100% = Free premium instantly (no payment needed)"
                    : `${discountPercent}% off the regular price via Stripe`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Max Uses</label>
                  <input type="number" min={1} value={maxUses} onChange={e => setMaxUses(e.target.value)}
                    placeholder="Unlimited"
                    className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors" />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Expires At</label>
                  <input type="datetime-local" value={expiresAt} onChange={e => setExpiresAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white focus:outline-none focus:border-primary/50 transition-colors" />
                </div>
              </div>
            </div>

            {formErr && (
              <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2 text-xs text-red-400">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> {formErr}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button type="button" onClick={() => setShowForm(false)}
                className="flex-1 py-2 rounded-xl border border-white/10 text-sm text-muted-foreground hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button type="submit" disabled={acting === 'create'}
                className="flex-1 flex items-center justify-center gap-2 py-2 rounded-xl bg-primary/20 hover:bg-primary/30 border border-primary/30 text-sm font-semibold text-primary transition-colors disabled:opacity-50">
                {acting === 'create' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">Coupon Codes</h1>
          <p className="text-sm text-muted-foreground">{coupons.length} coupon{coupons.length !== 1 ? "s" : ""} total</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="p-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-colors">
            <RefreshCw className="w-4 h-4 text-muted-foreground" />
          </button>
          <button onClick={openForm}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-primary/15 hover:bg-primary/25 border border-primary/30 text-xs font-semibold text-primary transition-colors">
            <Plus className="w-3.5 h-3.5" /> New Coupon
          </button>
        </div>
      </div>

      {toast && (
        <div className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
          toast.ok ? "border-green-500/20 bg-green-500/10 text-green-400" : "border-red-500/20 bg-red-500/10 text-red-400"
        }`}>
          {toast.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {toast.msg}
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Total Coupons", value: coupons.length,                          icon: Ticket },
          { label: "Active",        value: coupons.filter(c => c.active).length,    icon: ToggleRight },
          { label: "Total Uses",    value: coupons.reduce((s, c) => s + c.used_count, 0), icon: Users  },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="rounded-2xl border border-white/10 bg-card p-4 flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-primary" />
            </div>
            <div>
              <p className="text-lg font-bold text-white">{value}</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : coupons.length === 0 ? (
          <div className="py-20 text-center space-y-2">
            <Ticket className="w-10 h-10 text-muted-foreground/30 mx-auto" />
            <p className="text-sm text-muted-foreground">No coupon codes yet</p>
            <button onClick={openForm}
              className="text-xs text-primary hover:underline">Create the first one</button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm min-w-[700px]">
              <thead>
                <tr className="border-b border-white/[0.06] bg-white/[0.02]">
                  {["Code", "Discount", "Description", "Uses", "Expires", "Status", "Actions"].map(h => (
                    <th key={h} className={`px-4 py-3 text-xs font-semibold uppercase tracking-wider text-muted-foreground ${h === "Actions" ? "text-right" : "text-left"}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.04]">
                {coupons.map(c => {
                  const dl = discountLabel(c.discount_percent ?? 100);
                  return (
                    <tr key={c.code} className={`hover:bg-white/[0.02] transition-colors ${!c.active || isExpired(c) ? "opacity-60" : ""}`}>
                      <td className="px-4 py-3">
                        <span className="font-mono font-bold text-white text-xs bg-white/5 border border-white/10 px-2.5 py-1 rounded-lg">
                          {c.code}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${dl.cls}`}>
                          <Percent className="w-2.5 h-2.5" />
                          {dl.text}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground max-w-[160px] truncate">
                        {c.description ?? <span className="italic">No description</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-white font-semibold">{c.used_count}</span>
                          {c.max_uses !== null && (
                            <>
                              <span className="text-xs text-muted-foreground">/ {c.max_uses}</span>
                              <div className="w-14 h-1 rounded-full bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-primary transition-all"
                                  style={{ width: `${Math.min(100, usagePercent(c) ?? 0)}%` }}
                                />
                              </div>
                            </>
                          )}
                          {c.max_uses === null && <span className="text-[10px] text-muted-foreground">unlimited</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        {c.expires_at ? (
                          <span className={`flex items-center gap-1 text-xs ${isExpired(c) ? "text-red-400" : "text-muted-foreground"}`}>
                            <Calendar className="w-3 h-3 shrink-0" />
                            {new Date(c.expires_at).toLocaleDateString()}
                            {isExpired(c) && " (expired)"}
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">Never</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {c.active && !isExpired(c) ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border border-green-500/20 bg-green-500/10 text-green-400">Active</span>
                        ) : isExpired(c) ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border border-orange-500/20 bg-orange-500/10 text-orange-400">Expired</span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border border-white/10 bg-white/5 text-muted-foreground">Disabled</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1.5 justify-end">
                          <button
                            onClick={() => toggleCoupon(c)}
                            disabled={!!acting}
                            title={c.active ? "Disable" : "Enable"}
                            className={`p-1.5 rounded-lg border transition-colors disabled:opacity-50 ${
                              c.active
                                ? "bg-green-500/10 border-green-500/20 text-green-400 hover:bg-green-500/20"
                                : "bg-white/5 border-white/10 text-muted-foreground hover:bg-white/10"
                            }`}
                          >
                            {acting === "tog-" + c.code
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : c.active ? <ToggleRight className="w-3.5 h-3.5" /> : <ToggleLeft className="w-3.5 h-3.5" />
                            }
                          </button>
                          <button
                            onClick={() => deleteCoupon(c)}
                            disabled={!!acting}
                            title="Delete"
                            className="p-1.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                          >
                            {acting === "del-" + c.code
                              ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              : <Trash2 className="w-3.5 h-3.5" />
                            }
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Info box */}
      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-xs text-muted-foreground space-y-1">
        <p className="font-semibold text-white/60">How coupon codes work</p>
        <p><strong className="text-primary">100% discount</strong> — grants instant free Premium, no payment needed. Bot sends a DM on redemption.</p>
        <p><strong className="text-white/60">Partial discount (e.g. 50%)</strong> — shows the user a discounted price on the Subscription page. They pay via Stripe at the reduced monthly rate.</p>
        <p>Users can only redeem each code once. Set a max uses limit to control how many people can use a code.</p>
      </div>
    </div>
  );
}

export default withAdminAuth(AdminCouponsPage);
