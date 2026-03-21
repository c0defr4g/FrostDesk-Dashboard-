import { Navbar } from "@/components/layout/Navbar";
import { useGetGuilds, useGetMe } from "@workspace/api-client-react";
import { Search, Server, Users, Settings2, ArrowRight } from "lucide-react";
import { useState } from "react";
import { Link, Redirect } from "wouter";
import { motion } from "framer-motion";

export function Servers() {
  const { data: user, isLoading: isUserLoading } = useGetMe({ query: { retry: false } });
  const { data: guilds, isLoading: isGuildsLoading } = useGetGuilds();
  const [search, setSearch] = useState("");

  if (isUserLoading) return null;
  if (!user) return <Redirect to="/" />;

  const filtered = (guilds ?? []).filter(g =>
    g.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-[#080a14]">
      <Navbar />

      <main className="max-w-7xl mx-auto px-5 md:px-8 py-10">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-2xl font-bold text-white mb-1">My Servers</h1>
            <p className="text-muted-foreground text-sm">Select a server where you have Administrator permissions and the bot is present.</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search servers…"
              className="w-full h-10 pl-9 pr-4 rounded-xl bg-[#0d0f1a] border border-white/[0.06] text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
            />
          </div>
        </div>

        {isGuildsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-52 rounded-2xl bg-white/[0.03] border border-white/[0.04] animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.06] bg-[#0d0f1a] py-20 text-center">
            <div className="w-14 h-14 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-4">
              <Server className="w-7 h-7 text-muted-foreground" />
            </div>
            <h3 className="text-lg font-semibold text-white mb-2">No servers found</h3>
            <p className="text-sm text-muted-foreground max-w-xs mx-auto">
              Make sure you have Administrator permission and the FrostPanel bot is invited to the server.
            </p>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
          >
            {filtered.map((guild, idx) => (
              <motion.div
                key={guild.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.04 }}
              >
                <Link href={`/servers/${guild.id}`}>
                  <div className="group rounded-2xl border border-white/[0.06] bg-[#0d0f1a] p-5 flex flex-col cursor-pointer hover:border-primary/30 hover:bg-[#0f1120] transition-all duration-200">
                    {/* Icon */}
                    <div className="mb-4">
                      {guild.iconUrl ? (
                        <img src={guild.iconUrl} alt={guild.name} className="w-14 h-14 rounded-2xl shadow-lg" />
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-xl font-bold text-white">
                          {guild.name.charAt(0)}
                        </div>
                      )}
                    </div>

                    <h3 className="font-semibold text-white text-sm mb-1 truncate leading-snug">{guild.name}</h3>
                    <div className="flex items-center gap-1 text-xs text-muted-foreground mb-4">
                      <Users className="w-3.5 h-3.5" />
                      {guild.memberCount ? `${guild.memberCount.toLocaleString()} members` : "Members unknown"}
                    </div>

                    <div className="mt-auto">
                      <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-primary/10 border border-primary/20 text-primary text-xs font-semibold group-hover:bg-primary group-hover:text-white transition-all">
                        Manage Server
                        <ArrowRight className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </motion.div>
        )}
      </main>
    </div>
  );
}
