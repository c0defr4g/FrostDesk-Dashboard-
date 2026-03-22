import { useEffect, useState } from "react";
import { AdminLayout } from "@/components/layout/AdminLayout";
import { Loader2, CheckCircle, XCircle, Info } from "lucide-react";

interface Settings {
  ADMIN_USER_IDS: string;
  CRYPTO_BTC_ADDRESS: string; CRYPTO_LTC_ADDRESS: string; CRYPTO_USDT_ADDRESS: string;
  PAYPAL_SANDBOX: string; NODE_ENV: string;
  cryptoConfigured: { btc: boolean; ltc: boolean; usdt: boolean };
}

function Row({ label, value, configured, hint }: { label: string; value: string; configured?: boolean; hint?: string }) {
  return (
    <div className="flex items-start justify-between py-4 border-b border-white/[0.05] last:border-0 gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-white font-mono">{label}</p>
          {configured !== undefined && (
            configured
              ? <CheckCircle className="w-4 h-4 text-green-400" />
              : <XCircle className="w-4 h-4 text-red-400" />
          )}
        </div>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div className="shrink-0 text-right">
        {value ? (
          <code className="text-xs bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-white/70 font-mono">
            {value}
          </code>
        ) : (
          <span className="text-xs italic text-red-400/70">Not set</span>
        )}
      </div>
    </div>
  );
}

export default function AdminSettings() {
  const apiBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    fetch(`${apiBase}/api/admin/settings`, { credentials: "include" })
      .then(r => r.json())
      .then(setSettings)
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminLayout>
      <div className="space-y-6 max-w-2xl">
        <div>
          <h1 className="text-2xl font-bold text-white">Settings</h1>
          <p className="text-sm text-muted-foreground">Current environment configuration (read-only — edit via Replit Secrets)</p>
        </div>

        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
        ) : settings ? (
          <>
            {/* Admin */}
            <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.06] bg-white/[0.02]">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Access Control</p>
              </div>
              <div className="px-5">
                <Row
                  label="ADMIN_USER_IDS"
                  value={settings.ADMIN_USER_IDS}
                  hint="Comma-separated Discord user IDs with admin access"
                />
              </div>
            </div>

            {/* Crypto */}
            <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.06] bg-white/[0.02]">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Crypto Wallets</p>
              </div>
              <div className="px-5">
                <Row label="CRYPTO_BTC_ADDRESS"  value={settings.CRYPTO_BTC_ADDRESS}  configured={settings.cryptoConfigured.btc}  hint="Bitcoin mainnet address" />
                <Row label="CRYPTO_LTC_ADDRESS"  value={settings.CRYPTO_LTC_ADDRESS}  configured={settings.cryptoConfigured.ltc}  hint="Litecoin address" />
                <Row label="CRYPTO_USDT_ADDRESS" value={settings.CRYPTO_USDT_ADDRESS} configured={settings.cryptoConfigured.usdt} hint="USDT TRC20 (Tron) address" />
              </div>
            </div>

            {/* PayPal */}
            <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.06] bg-white/[0.02]">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">PayPal</p>
              </div>
              <div className="px-5">
                <Row label="PAYPAL_SANDBOX" value={settings.PAYPAL_SANDBOX} hint="true = sandbox mode, false = live production" />
              </div>
            </div>

            {/* System */}
            <div className="rounded-2xl border border-white/10 bg-card overflow-hidden">
              <div className="px-5 py-3.5 border-b border-white/[0.06] bg-white/[0.02]">
                <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">System</p>
              </div>
              <div className="px-5">
                <Row label="NODE_ENV" value={settings.NODE_ENV} />
              </div>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
              <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <p className="text-xs text-primary/80">
                To change any setting, update the corresponding Secret in Replit → Secrets panel, then restart the API server.
              </p>
            </div>
          </>
        ) : (
          <p className="text-muted-foreground text-sm">Failed to load settings.</p>
        )}
      </div>
    </AdminLayout>
  );
}
