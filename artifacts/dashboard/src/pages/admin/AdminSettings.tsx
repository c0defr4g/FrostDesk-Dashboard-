import { useEffect, useState } from "react";
import { withAdminAuth } from "@/components/layout/AdminLayout";
import { Loader2, CheckCircle, XCircle, Info } from "lucide-react";

interface Settings {
  ADMIN_EMAIL: string; ADMIN_PASSWORD: string;
  CRYPTO_BTC_ADDRESS: string; CRYPTO_LTC_ADDRESS: string; CRYPTO_USDT_ADDRESS: string;
  PAYPAL_SANDBOX: string; NODE_ENV: string;
  cryptoConfigured: { btc: boolean; ltc: boolean; usdt: boolean };
}

function Row({ label, value, configured, hint }: {
  label: string; value: string; configured?: boolean; hint?: string;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between py-4 border-b border-white/[0.05] last:border-0 gap-2 sm:gap-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-sm font-semibold text-white font-mono">{label}</p>
          {configured !== undefined && (
            configured
              ? <CheckCircle className="w-4 h-4 text-green-400 shrink-0" />
              : <XCircle className="w-4 h-4 text-red-400 shrink-0" />
          )}
        </div>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div className="shrink-0">
        {value ? (
          <code className="text-xs bg-white/5 border border-white/10 rounded-lg px-2.5 py-1 text-white/70 font-mono break-all">
            {value}
          </code>
        ) : (
          <span className="text-xs italic text-red-400/70">Not set</span>
        )}
      </div>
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
  const apiBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loading,  setLoading]  = useState(true);

  useEffect(() => {
    fetch(`${apiBase}/api/admin/settings`, { credentials: "include" })
      .then(r => r.json()).then(setSettings).finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-white">Settings</h1>
        <p className="text-sm text-muted-foreground">Environment configuration — read-only. Edit via Replit Secrets.</p>
      </div>

      {loading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>
      ) : settings ? (
        <>
          <Section title="Admin Credentials">
            <Row label="ADMIN_EMAIL"    value={settings.ADMIN_EMAIL}    hint="Email used to log in to admin panel" />
            <Row label="ADMIN_PASSWORD" value={settings.ADMIN_PASSWORD} hint="Admin panel password" />
          </Section>

          <Section title="Crypto Wallets">
            <Row label="CRYPTO_BTC_ADDRESS"  value={settings.CRYPTO_BTC_ADDRESS}  configured={settings.cryptoConfigured.btc}  hint="Bitcoin mainnet" />
            <Row label="CRYPTO_LTC_ADDRESS"  value={settings.CRYPTO_LTC_ADDRESS}  configured={settings.cryptoConfigured.ltc}  hint="Litecoin" />
            <Row label="CRYPTO_USDT_ADDRESS" value={settings.CRYPTO_USDT_ADDRESS} configured={settings.cryptoConfigured.usdt} hint="USDT TRC20 (Tron)" />
          </Section>

          <Section title="PayPal">
            <Row label="PAYPAL_SANDBOX" value={settings.PAYPAL_SANDBOX} hint="true = sandbox, false = live" />
          </Section>

          <Section title="System">
            <Row label="NODE_ENV" value={settings.NODE_ENV} />
          </Section>

          <div className="flex items-start gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
            <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p className="text-xs text-primary/80">
              To update any value, go to Replit → Secrets panel, edit the secret, then restart the API server.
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
