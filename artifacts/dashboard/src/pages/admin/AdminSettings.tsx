import { useEffect, useState } from "react";
import { withAdminAuth } from "@/components/layout/AdminLayout";
import { Loader2, CheckCircle, XCircle, Save, Edit2, AlertTriangle, Info, Lock } from "lucide-react";

interface Settings {
  ADMIN_EMAIL: string; ADMIN_PASSWORD: string;
  CRYPTO_BTC_ADDRESS: string; CRYPTO_LTC_ADDRESS: string; CRYPTO_USDT_ADDRESS: string;
  PAYPAL_SANDBOX: string; PAYPAL_CLIENT_ID: string; PAYPAL_PLAN_ID: string; NODE_ENV: string;
  cryptoConfigured: { btc: boolean; ltc: boolean; usdt: boolean };
}

type Editable = {
  CRYPTO_BTC_ADDRESS: string; CRYPTO_LTC_ADDRESS: string; CRYPTO_USDT_ADDRESS: string;
  PAYPAL_SANDBOX: string; PAYPAL_CLIENT_ID: string; PAYPAL_PLAN_ID: string;
};

function ReadOnlyRow({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between py-4 border-b border-white/[0.05] last:border-0 gap-2 sm:gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-white font-mono">{label}</p>
          <Lock className="w-3 h-3 text-muted-foreground" />
        </div>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      {value ? (
        <code className="shrink-0 text-xs bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-white/70 font-mono">{value}</code>
      ) : (
        <span className="text-xs italic text-red-400/70">Not set</span>
      )}
    </div>
  );
}

function EditableField({ label, fieldKey, value, hint, placeholder, configured, onChange }: {
  label: string; fieldKey: string; value: string; hint?: string; placeholder?: string;
  configured?: boolean; onChange: (k: string, v: string) => void;
}) {
  return (
    <div className="py-4 border-b border-white/[0.05] last:border-0 space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <p className="text-sm font-semibold text-white font-mono">{label}</p>
        {configured !== undefined && (
          configured
            ? <CheckCircle className="w-4 h-4 text-green-400" />
            : <XCircle className="w-4 h-4 text-red-400" />
        )}
        <Edit2 className="w-3 h-3 text-primary" />
      </div>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      <input
        value={value}
        onChange={e => onChange(fieldKey, e.target.value)}
        placeholder={placeholder ?? label}
        className="w-full px-3 py-2 rounded-xl border border-white/10 bg-white/5 text-sm text-white font-mono placeholder:text-muted-foreground focus:outline-none focus:border-primary/50 transition-colors"
      />
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
      <div className="px-5 py-3.5 border-b border-white/[0.06] bg-white/[0.02]">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</p>
      </div>
      <div className="px-5">{children}</div>
    </div>
  );
}

function AdminSettingsPage() {
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [editable, setEditable] = useState<Editable>({
    CRYPTO_BTC_ADDRESS: '', CRYPTO_LTC_ADDRESS: '', CRYPTO_USDT_ADDRESS: '',
    PAYPAL_SANDBOX: 'false', PAYPAL_CLIENT_ID: '', PAYPAL_PLAN_ID: '',
  });
  const [loading, setLoading] = useState(true);
  const [saving,  setSaving]  = useState(false);
  const [toast,   setToast]   = useState<{ msg: string; ok: boolean } | null>(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/settings`, { credentials: "include" });
      const d: Settings = await r.json();
      setSettings(d);
      setEditable({
        CRYPTO_BTC_ADDRESS:  d.CRYPTO_BTC_ADDRESS  || '',
        CRYPTO_LTC_ADDRESS:  d.CRYPTO_LTC_ADDRESS  || '',
        CRYPTO_USDT_ADDRESS: d.CRYPTO_USDT_ADDRESS || '',
        PAYPAL_SANDBOX:      d.PAYPAL_SANDBOX       || 'false',
        PAYPAL_CLIENT_ID:    d.PAYPAL_CLIENT_ID     || '',
        PAYPAL_PLAN_ID:      d.PAYPAL_PLAN_ID       || '',
      });
    } finally { setLoading(false); }
  };

  useEffect(() => { loadSettings(); }, []);

  const onChange = (k: string, v: string) => setEditable(prev => ({ ...prev, [k]: v }));

  const save = async () => {
    setSaving(true);
    try {
      const r = await fetch(`${apiBase}/api/admin/settings`, {
        method: "PUT", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editable),
      });
      const d = await r.json();
      const ok = r.ok && d.ok;
      setToast({ msg: ok ? "Settings saved!" : (d.error ?? "Save failed"), ok });
      if (ok) await loadSettings();
    } catch { setToast({ msg: "Network error", ok: false }); }
    finally { setSaving(false); setTimeout(() => setToast(null), 3500); }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-white">Settings</h1>
          <p className="text-sm text-muted-foreground">Manage payment addresses and configuration</p>
        </div>
        <button onClick={save} disabled={saving || loading}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary hover:bg-primary/90 text-white text-sm font-semibold transition-colors disabled:opacity-50">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          Save
        </button>
      </div>

      {toast && (
        <div className={`rounded-xl border px-4 py-3 text-sm flex items-center gap-2 ${
          toast.ok ? "border-green-500/20 bg-green-500/10 text-green-400" : "border-red-500/20 bg-red-500/10 text-red-400"
        }`}>
          {toast.ok ? <CheckCircle className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
          {toast.msg}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : settings ? (
        <>
          {/* Read-only: admin credentials */}
          <Section title="Admin Credentials (Read-only — edit via Replit Secrets)">
            <ReadOnlyRow label="ADMIN_EMAIL"    value={settings.ADMIN_EMAIL}    hint="Login email — change in Replit Secrets panel" />
            <ReadOnlyRow label="ADMIN_PASSWORD" value={settings.ADMIN_PASSWORD} hint="Login password — change in Replit Secrets panel" />
          </Section>

          {/* Editable: crypto wallets */}
          <Section title="Crypto Wallet Addresses">
            <EditableField
              label="CRYPTO_BTC_ADDRESS"  fieldKey="CRYPTO_BTC_ADDRESS"
              value={editable.CRYPTO_BTC_ADDRESS}  onChange={onChange}
              hint="Bitcoin mainnet wallet address"
              placeholder="bc1q…"
              configured={settings.cryptoConfigured.btc}
            />
            <EditableField
              label="CRYPTO_LTC_ADDRESS"  fieldKey="CRYPTO_LTC_ADDRESS"
              value={editable.CRYPTO_LTC_ADDRESS}  onChange={onChange}
              hint="Litecoin wallet address"
              placeholder="ltc1q… or L…"
              configured={settings.cryptoConfigured.ltc}
            />
            <EditableField
              label="CRYPTO_USDT_ADDRESS" fieldKey="CRYPTO_USDT_ADDRESS"
              value={editable.CRYPTO_USDT_ADDRESS} onChange={onChange}
              hint="USDT TRC20 (Tron) wallet address"
              placeholder="T…"
              configured={settings.cryptoConfigured.usdt}
            />
          </Section>

          {/* Editable: PayPal */}
          <Section title="PayPal Configuration">
            <EditableField
              label="PAYPAL_CLIENT_ID"  fieldKey="PAYPAL_CLIENT_ID"
              value={editable.PAYPAL_CLIENT_ID}  onChange={onChange}
              hint="PayPal Client ID for subscription buttons"
              placeholder="AY…"
              configured={!!editable.PAYPAL_CLIENT_ID}
            />
            <EditableField
              label="PAYPAL_PLAN_ID"  fieldKey="PAYPAL_PLAN_ID"
              value={editable.PAYPAL_PLAN_ID}  onChange={onChange}
              hint="PayPal Billing Plan ID (starts with P-)"
              placeholder="P-…"
              configured={!!editable.PAYPAL_PLAN_ID}
            />
            <div className="py-4 last:border-0 space-y-2">
              <p className="text-sm font-semibold text-white font-mono flex items-center gap-2">
                PAYPAL_SANDBOX <Edit2 className="w-3 h-3 text-primary" />
              </p>
              <p className="text-xs text-muted-foreground">true = sandbox mode, false = live payments</p>
              <div className="flex gap-3">
                {['false', 'true'].map(v => (
                  <button key={v} onClick={() => onChange('PAYPAL_SANDBOX', v)}
                    className={`flex-1 py-2 rounded-xl text-sm font-semibold border transition-colors ${
                      editable.PAYPAL_SANDBOX === v
                        ? v === 'true'
                          ? "bg-yellow-500/15 border-yellow-500/30 text-yellow-400"
                          : "bg-green-500/15 border-green-500/30 text-green-400"
                        : "border-white/10 bg-white/5 text-muted-foreground hover:bg-white/10"
                    }`}>
                    {v === 'true' ? 'Sandbox' : 'Live'}
                  </button>
                ))}
              </div>
            </div>
          </Section>

          {/* Read-only: system */}
          <Section title="System">
            <ReadOnlyRow label="NODE_ENV" value={settings.NODE_ENV} />
          </Section>

          <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p className="text-xs text-primary/80">
              Crypto addresses and PayPal settings are saved to the database. Changes take effect immediately — no server restart needed.
            </p>
          </div>
        </>
      ) : (
        <p className="text-muted-foreground text-sm">Failed to load settings.</p>
      )}
    </div>
  );
}

export default withAdminAuth(AdminSettingsPage);
