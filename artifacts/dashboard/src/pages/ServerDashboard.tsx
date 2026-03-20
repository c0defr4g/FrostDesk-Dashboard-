import { ServerLayout } from "@/components/layout/ServerLayout";
import { Navbar } from "@/components/layout/Navbar";
import { useGetGuildStats, useGetGuildTickets } from "@workspace/api-client-react";
import { useParams } from "wouter";
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Inbox, MessageSquare, CheckCircle2, FileText, Activity } from "lucide-react";
import { motion } from "framer-motion";

export function ServerDashboard() {
  const { guildId } = useParams();
  if (!guildId) return null;

  const { data: stats, isLoading: isStatsLoading } = useGetGuildStats(guildId);
  const { data: recentData, isLoading: isTicketsLoading } = useGetGuildTickets(guildId, { limit: 5 });

  const statCards = [
    { title: "Total Tickets", value: stats?.totalTickets || 0, icon: Inbox, color: "text-blue-500", bg: "bg-blue-500/10" },
    { title: "Open Tickets", value: stats?.openTickets || 0, icon: Activity, color: "text-green-500", bg: "bg-green-500/10" },
    { title: "Closed Tickets", value: stats?.closedTickets || 0, icon: CheckCircle2, color: "text-gray-400", bg: "bg-gray-400/10" },
    { title: "Transcripts", value: stats?.totalTranscripts || 0, icon: FileText, color: "text-purple-500", bg: "bg-purple-500/10" },
  ];

  const chartData = [
    { name: "Open", count: stats?.openTickets || 0 },
    { name: "Closed", count: stats?.closedTickets || 0 },
  ];

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <ServerLayout guildId={guildId}>
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-3xl font-display font-bold text-white mb-2">Dashboard Overview</h1>
          <p className="text-muted-foreground mb-8">Here's a summary of your server's ticket activity.</p>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
            {statCards.map((stat, idx) => (
              <Card key={idx} className="glass-panel border-white/5 bg-card/40 overflow-hidden relative">
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-muted-foreground mb-1">{stat.title}</p>
                      {isStatsLoading ? (
                        <div className="h-8 w-16 bg-white/10 rounded animate-pulse"></div>
                      ) : (
                        <h3 className="text-3xl font-bold text-white">{stat.value.toLocaleString()}</h3>
                      )}
                    </div>
                    <div className={`h-12 w-12 rounded-xl flex items-center justify-center ${stat.bg}`}>
                      <stat.icon className={`h-6 w-6 ${stat.color}`} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
            <Card className="glass-panel border-white/5 bg-card/40 lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-lg text-white">Ticket Status Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-[300px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
                      <XAxis dataKey="name" stroke="rgba(255,255,255,0.4)" axisLine={false} tickLine={false} />
                      <YAxis stroke="rgba(255,255,255,0.4)" axisLine={false} tickLine={false} />
                      <Tooltip 
                        cursor={{fill: 'rgba(255,255,255,0.05)'}} 
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: 'rgba(255,255,255,0.1)', borderRadius: '8px' }}
                      />
                      <Bar dataKey="count" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} maxBarSize={60} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            <Card className="glass-panel border-white/5 bg-card/40">
              <CardHeader>
                <CardTitle className="text-lg text-white">Recent Tickets</CardTitle>
              </CardHeader>
              <CardContent>
                {isTicketsLoading ? (
                  <div className="space-y-4">
                    {[1, 2, 3, 4].map(i => <div key={i} className="h-12 bg-white/5 rounded animate-pulse"></div>)}
                  </div>
                ) : recentData?.tickets.length === 0 ? (
                  <div className="text-center py-10 text-muted-foreground">
                    <MessageSquare className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>No recent tickets</p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {recentData?.tickets.map(ticket => (
                      <div key={ticket.id} className="flex items-center justify-between p-3 rounded-xl bg-white/5 hover:bg-white/10 transition-colors">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-white">#{ticket.ticketNumber}</span>
                            <span className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded-full ${ticket.status === 'open' ? 'bg-green-500/20 text-green-400' : 'bg-gray-500/20 text-gray-400'}`}>
                              {ticket.status}
                            </span>
                          </div>
                          <p className="text-sm text-muted-foreground truncate w-32 sm:w-48">{ticket.username}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </motion.div>
      </ServerLayout>
    </div>
  );
}
