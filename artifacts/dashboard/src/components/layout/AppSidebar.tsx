import { Link, useLocation } from "wouter";
import { LayoutDashboard, Ticket, SquareStack, FileText, UserCircle2, Menu, CreditCard, ChevronRight } from "lucide-react";
import { useGetMe } from "@workspace/api-client-react";
import { useState } from "react";

interface AppSidebarProps {
  guildId: string;
  guildName?: string;
  guildIcon?: string;
}

const navItems = (guildId: string) => [
  { title: "Dashboard",  url: `/servers/${guildId}`,              icon: LayoutDashboard },
  { title: "Tickets",    url: `/servers/${guildId}/tickets`,       icon: Ticket         },
  { title: "Panels",     url: `/servers/${guildId}/panels`,        icon: SquareStack    },
  { title: "Transcripts",   url: `/servers/${guildId}/transcripts`,   icon: FileText    },
  { title: "Subscription",  url: `/servers/${guildId}/subscription`,  icon: CreditCard  },
  { title: "Account",       url: `/servers/${guildId}/account`,       icon: UserCircle2 },
];

function SidebarContent({ guildId, guildName, guildIcon }: AppSidebarProps) {
  const [location] = useLocation();
  const { data: user } = useGetMe({ query: { retry: false } });
  const items = navItems(guildId);

  return (
    <div className="flex flex-col h-full">
      {/* Logo */}
      <div className="px-5 pt-6 pb-4 border-b border-white/5">
        <Link href="/servers" className="flex items-center gap-3 group">
          <div className="w-9 h-9 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30">
            <span className="text-primary font-black text-sm">FP</span>
          </div>
          <div>
            <span className="font-bold text-white text-base">Frost</span><span className="font-bold text-primary text-base">Panel</span>
          </div>
        </Link>
        {guildName && (
          <div className="mt-3 flex items-center gap-2 px-1">
            {guildIcon
              ? <img src={guildIcon} alt={guildName} className="w-5 h-5 rounded-full" />
              : <div className="w-5 h-5 rounded-full bg-secondary flex items-center justify-center text-[10px] font-bold text-white">{guildName[0]}</div>
            }
            <span className="text-xs text-muted-foreground font-medium truncate">{guildName}</span>
          </div>
        )}
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5 overflow-y-auto">
        <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 px-3 mb-3">Menu</p>
        {items.map((item) => {
          const isActive = location === item.url || (item.url !== `/servers/${guildId}` && location.startsWith(item.url));
          return (
            <Link key={item.title} href={item.url}>
              <div className={`
                flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-all duration-150 text-sm font-medium border
                ${isActive
                  ? "bg-primary/15 text-primary border-primary/20"
                  : "text-muted-foreground hover:bg-white/5 hover:text-white border-transparent"}
              `}>
                <item.icon className="h-[18px] w-[18px] shrink-0" />
                <span>{item.title}</span>
                {isActive && <ChevronRight className="w-3.5 h-3.5 ml-auto opacity-60" />}
              </div>
            </Link>
          );
        })}
      </nav>

      {/* User */}
      <div className="border-t border-white/5 p-3">
        {user ? (
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-white/5 transition-colors">
            <img
              src={user.avatarUrl ?? `https://cdn.discordapp.com/embed/avatars/0.png`}
              alt={user.username}
              className="w-8 h-8 rounded-full border border-white/10"
            />
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-white truncate">{user.username}</p>
              <p className="text-[10px] text-muted-foreground">Administrator</p>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export function AppSidebar({ guildId, guildName, guildIcon }: AppSidebarProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      {/* Mobile toggle button */}
      <button
        className="md:hidden fixed top-4 left-4 z-50 w-9 h-9 rounded-xl bg-card border border-white/10 shadow-lg flex items-center justify-center text-white"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        <Menu className="h-4 w-4" />
      </button>

      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="md:hidden fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar panel */}
      <aside className={`
        fixed md:static inset-y-0 left-0 z-50 w-60 shrink-0
        bg-sidebar border-r border-white/[0.06]
        transition-transform duration-300 ease-in-out
        ${mobileOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"}
      `}>
        <SidebarContent guildId={guildId} guildName={guildName} guildIcon={guildIcon} />
      </aside>
    </>
  );
}
