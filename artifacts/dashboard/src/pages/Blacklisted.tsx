import { useEffect, useState } from "react";
import { ShieldX, Clock, MessageSquare, LogOut, RefreshCw } from "lucide-react";

interface BanInfo {
  reason: string | null;
  expiresAt: string | null;
}

export function BlacklistedPage({ reason, expiresAt }: BanInfo) {
  const [timeLeft, setTimeLeft] = useState<string | null>(null);
  const apiBase = (import.meta.env.BASE_URL ?? "/").replace(/\/$/, "");

  useEffect(() => {
    if (!expiresAt) return;
    const update = () => {
      const diff = new Date(expiresAt).getTime() - Date.now();
      if (diff <= 0) { setTimeLeft("Expired — please refresh"); return; }
      const d = Math.floor(diff / 86400000);
      const h = Math.floor((diff % 86400000) / 3600000);
      const m = Math.floor((diff % 3600000) / 60000);
      const s = Math.floor((diff % 60000) / 1000);
      const parts = [];
      if (d > 0) parts.push(`${d}d`);
      if (h > 0) parts.push(`${h}h`);
      if (m > 0) parts.push(`${m}m`);
      parts.push(`${s}s`);
      setTimeLeft(parts.join(' '));
    };
    update();
    const t = setInterval(update, 1000);
    return () => clearInterval(t);
  }, [expiresAt]);

  const logout = async () => {
    await fetch(`${apiBase}/api/auth/logout`, { method: "POST", credentials: "include" });
    window.location.href = (import.meta.env.BASE_URL ?? "/");
  };

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      {/* Background glow */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-red-500/5 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        {/* Card */}
        <div className="rounded-3xl border border-red-500/20 bg-card/80 backdrop-blur-sm p-8 text-center space-y-6 shadow-2xl">
          {/* Icon */}
          <div className="flex justify-center">
            <div className="w-20 h-20 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
              <ShieldX className="w-10 h-10 text-red-400" />
            </div>
          </div>

          {/* Title */}
          <div>
            <h1 className="text-2xl font-black text-white">You're Blacklisted</h1>
            <p className="text-sm text-muted-foreground mt-1">
              Your account has been restricted from accessing FrostPanel.
            </p>
          </div>

          {/* Reason */}
          <div className="rounded-2xl border border-white/[0.06] bg-white/[0.03] p-4 text-left space-y-3">
            <div className="flex items-start gap-3">
              <MessageSquare className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Reason</p>
                <p className="text-sm text-white mt-0.5">{reason || "No reason provided"}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
              <div>
                <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">Duration</p>
                {expiresAt ? (
                  <div>
                    <p className="text-sm text-white mt-0.5">
                      Expires: {new Date(expiresAt).toLocaleString()}
                    </p>
                    {timeLeft && (
                      <p className="text-xs text-red-400 mt-0.5 font-mono">
                        {timeLeft} remaining
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-red-400 font-semibold mt-0.5">Permanent</p>
                )}
              </div>
            </div>
          </div>

          {/* Appeal text */}
          <p className="text-xs text-muted-foreground">
            If you believe this is a mistake, contact a server administrator.
            {expiresAt && " Your access will be automatically restored when the ban expires."}
          </p>

          {/* Buttons */}
          <div className="flex gap-3">
            {expiresAt && (
              <button
                onClick={() => window.location.reload()}
                className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-sm text-muted-foreground transition-colors"
              >
                <RefreshCw className="w-4 h-4" /> Refresh
              </button>
            )}
            <button
              onClick={logout}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl border border-red-500/20 bg-red-500/10 hover:bg-red-500/20 text-sm font-semibold text-red-400 transition-colors"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-muted-foreground mt-6">FrostPanel</p>
      </div>
    </div>
  );
}
