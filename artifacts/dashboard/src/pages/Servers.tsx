import { Navbar } from "@/components/layout/Navbar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useGetGuilds, useGetMe } from "@workspace/api-client-react";
import { Search, Server, Users } from "lucide-react";
import { useState } from "react";
import { Link, Redirect } from "wouter";
import { motion } from "framer-motion";

export function Servers() {
  const { data: user, isLoading: isUserLoading } = useGetMe({ query: { retry: false } });
  const { data: guilds, isLoading: isGuildsLoading } = useGetGuilds();
  const [search, setSearch] = useState("");

  if (isUserLoading) return null;
  if (!user) return <Redirect to="/" />;

  const filteredGuilds = guilds?.filter(g => g.name.toLowerCase().includes(search.toLowerCase())) || [];

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-6">
          <div>
            <h1 className="text-4xl font-display font-bold text-white mb-2">My Servers</h1>
            <p className="text-muted-foreground">Select a server to manage FrostDesk ticket settings.</p>
          </div>
          <div className="relative w-full md:w-96">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
            <Input 
              placeholder="Search servers..." 
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 bg-card border-white/10 h-12 rounded-xl text-base focus-visible:ring-primary/50"
            />
          </div>
        </div>

        {isGuildsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-64 rounded-3xl bg-card border border-white/5 animate-pulse"></div>
            ))}
          </div>
        ) : filteredGuilds.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 text-center glass-panel rounded-3xl">
            <Server className="h-16 w-16 text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-2xl font-bold text-white mb-2">No servers found</h3>
            <p className="text-muted-foreground max-w-md">
              Make sure you have Administrator permissions in the server and that FrostDesk bot is invited.
            </p>
          </div>
        ) : (
          <motion.div 
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6"
          >
            {filteredGuilds.map((guild, idx) => (
              <motion.div
                key={guild.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="group glass-panel rounded-3xl p-6 flex flex-col hover-elevate relative overflow-hidden"
              >
                <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-primary to-accent opacity-0 group-hover:opacity-100 transition-opacity"></div>
                <div className="flex items-start justify-between mb-6">
                  {guild.iconUrl ? (
                    <img src={guild.iconUrl} alt={guild.name} className="w-16 h-16 rounded-2xl shadow-lg" />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-secondary flex items-center justify-center text-xl font-bold text-white border border-white/10">
                      {guild.name.charAt(0)}
                    </div>
                  )}
                </div>
                <h3 className="text-xl font-bold text-white mb-1 truncate">{guild.name}</h3>
                <div className="flex items-center text-sm text-muted-foreground mb-6">
                  <Users className="h-4 w-4 mr-1.5" />
                  {guild.memberCount ? `${guild.memberCount.toLocaleString()} members` : "Unknown members"}
                </div>
                
                <div className="mt-auto pt-4 border-t border-white/5">
                  <Button asChild className="w-full rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 font-semibold shadow-lg shadow-primary/20">
                    <Link href={`/servers/${guild.id}`}>Manage Server</Link>
                  </Button>
                </div>
              </motion.div>
            ))}
          </motion.div>
        )}
      </main>
    </div>
  );
}
