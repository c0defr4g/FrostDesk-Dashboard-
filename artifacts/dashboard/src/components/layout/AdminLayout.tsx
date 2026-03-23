import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import {
  Users, FileText, Database, Settings, LayoutDashboard,
  ChevronRight, Shield, Menu, X, LogOut, Loader2, Ticket,
} from "lucide-react";

const NAV = [
  { href: "/admin",            icon: LayoutDashboard, label: "Overview"  },
  { href: "/admin/users",      icon: Users,            label: "Users"     },
  { href: "/admin/coupons",    icon: Ticket,           label: "Coupons"   },
  { href: "/admin/logs",       icon: FileText,         label: "Logs"      },
  { href: "/admin/db",         icon: Database,         label: "Database"  },
  { href: "/admin/settings",   icon: Settings,         label: "Settings"  },
];

interface Props {
  children: ReactNode;
  adminEmail?: string;
}

export function AdminLayout({ children, adminEmail }: Props) {
  const [location, navigate] = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");

  // Close sidebar on route change (mobile)
  useEffect(() => { setSidebarOpen(false); }, [location]);

  const handleLogout = async () => {
    await fetch(`${apiBase}/api/admin/logout`, { method: "POST", credentials: "include" });
    navigate("/admin/login");
  };

  const SidebarContent = () => (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="px-5 py-5 border-b border-white/[0.06]">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-primary/20 border border-primary/30 flex items-center justify-center shrink-0">
            <Shield className="w-4 h-4 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-white">Admin Panel</p>
            <p className="text-[11px] text-muted-foreground truncate">{adminEmail ?? "FrostPanel"}</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {NAV.map(({ href, icon: Icon, label }) => {
          const active = location === href || (href !== "/admin" && location.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                active
                  ? "bg-primary/15 text-primary border border-primary/20"
                  : "text-muted-foreground hover:bg-white/5 hover:text-white border border-transparent"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{label}</span>
              {active && <ChevronRight className="w-3.5 h-3.5 ml-auto opacity-60" />}
            </Link>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-white/[0.06] space-y-1">
        <Link href="/servers" className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-muted-foreground hover:text-white hover:bg-white/5 transition-colors border border-transparent">
          <ChevronRight className="w-3.5 h-3.5 rotate-180 shrink-0" />
          <span>Back to Dashboard</span>
        </Link>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs text-red-400/70 hover:text-red-400 hover:bg-red-500/5 transition-colors border border-transparent"
        >
          <LogOut className="w-3.5 h-3.5 shrink-0" />
          <span>Sign Out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex w-60 shrink-0 flex-col border-r border-white/[0.06] bg-card/40">
        <SidebarContent />
      </aside>

      {/* Mobile sidebar overlay */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          {/* Backdrop */}
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          {/* Drawer */}
          <aside className="relative z-10 w-72 max-w-[85vw] flex flex-col bg-card border-r border-white/[0.06] shadow-2xl">
            <div className="absolute top-4 right-4">
              <button
                onClick={() => setSidebarOpen(false)}
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 transition-colors"
              >
                <X className="w-4 h-4 text-muted-foreground" />
              </button>
            </div>
            <SidebarContent />
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Mobile topbar */}
        <header className="lg:hidden flex items-center gap-3 px-4 py-3.5 border-b border-white/[0.06] bg-card/40 sticky top-0 z-40 backdrop-blur-sm">
          <button
            onClick={() => setSidebarOpen(true)}
            className="p-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 transition-colors"
          >
            <Menu className="w-4 h-4 text-muted-foreground" />
          </button>
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-primary" />
            <span className="text-sm font-bold text-white">Admin Panel</span>
          </div>
        </header>

        {/* Page content */}
        <main className="flex-1 p-4 sm:p-6 overflow-auto">
          {children}
        </main>
      </div>
    </div>
  );
}

// ── HOC: wraps a page with auth check + AdminLayout ───────────────────────────

export function withAdminAuth<P extends object>(Page: React.ComponentType<P>) {
  return function AdminAuthWrapper(props: P) {
    const [, navigate] = useLocation();
    const apiBase = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/$/, "");
    const [checking, setChecking] = useState(true);
    const [email, setEmail]       = useState<string | null>(null);

    useEffect(() => {
      fetch(`${apiBase}/api/admin/auth-check`, { credentials: "include" })
        .then(r => r.json())
        .then(d => {
          if (!d.authenticated) navigate("/admin/login");
          else setEmail(d.email);
        })
        .catch(() => navigate("/admin/login"))
        .finally(() => setChecking(false));
    }, []);

    if (checking) {
      return (
        <div className="min-h-screen bg-background flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-primary" />
        </div>
      );
    }

    return (
      <AdminLayout adminEmail={email ?? undefined}>
        <Page {...props} />
      </AdminLayout>
    );
  };
}
