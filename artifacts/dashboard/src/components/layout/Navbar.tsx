import { Link } from "wouter";
import { LogOut, User as UserIcon, Server } from "lucide-react";
import { useGetMe, useLogout } from "@workspace/api-client-react";

const BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/\$/, "");

export function Navbar() {
  const { data: user } = useGetMe({ query: { retry: false } });
  const logout = useLogout();

  const handleLogout = () => {
    logout.mutate(undefined, { onSuccess: () => { window.location.href = "/"; } });
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-white/[0.06] bg-[#080a14]/90 backdrop-blur-xl">
      <div className="flex h-14 items-center px-5 md:px-8 gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30">
            <span className="text-primary font-black text-xs">FP</span>
          </div>
          <span className="font-bold text-white text-base">Frost<span className="text-primary">Panel</span></span>
        </Link>

        <div className="ml-auto flex items-center gap-3">
          {user ? (
            <>
              <Link href="/servers">
                <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5 text-white text-sm hover:bg-white/10 transition-colors cursor-pointer">
                  <Server className="w-3.5 h-3.5 text-muted-foreground" />
                  My Servers
                </div>
              </Link>
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/5 border border-white/5">
                <img
                  src={user.avatarUrl ?? `https://cdn.discordapp.com/embed/avatars/0.png`}
                  alt={user.username}
                  className="w-5 h-5 rounded-full"
                />
                <span className="text-sm text-white hidden sm:block">{user.username}</span>
              </div>
              <button onClick={handleLogout}
                className="w-8 h-8 rounded-xl bg-white/5 border border-white/5 flex items-center justify-center text-muted-foreground hover:text-red-400 hover:bg-red-500/10 transition-colors">
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </>
          ) : (
            <a href={`${BASE}/api/auth/discord`}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors">
              Login with Discord
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
