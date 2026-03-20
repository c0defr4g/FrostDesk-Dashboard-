import { ServerLayout } from "@/components/layout/ServerLayout";
import { Navbar } from "@/components/layout/Navbar";
import { useParams } from "wouter";
import { useGetGuildTickets } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { format } from "date-fns";

export function ServerTickets() {
  const { guildId } = useParams();
  if (!guildId) return null;

  const { data, isLoading } = useGetGuildTickets(guildId, { limit: 100 });

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <ServerLayout guildId={guildId}>
        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-white mb-2">Ticket History</h1>
          <p className="text-muted-foreground">View all opened and closed tickets for this server.</p>
        </div>

        <div className="glass-panel border-white/5 bg-card/40 rounded-3xl overflow-hidden">
          {isLoading ? (
            <div className="p-8 space-y-4">
              {[1,2,3,4,5].map(i => <div key={i} className="h-12 bg-white/5 rounded-xl animate-pulse"></div>)}
            </div>
          ) : data?.tickets.length === 0 ? (
             <div className="text-center py-16 text-muted-foreground">
               <p>No tickets have been created yet.</p>
             </div>
          ) : (
            <Table>
              <TableHeader className="bg-black/20 hover:bg-black/20">
                <TableRow className="border-white/5">
                  <TableHead className="text-muted-foreground font-semibold">ID</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">User</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">Status</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">Panel</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">Claimed By</TableHead>
                  <TableHead className="text-muted-foreground font-semibold text-right">Created At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.tickets.map((ticket) => (
                  <TableRow key={ticket.id} className="border-white/5 hover:bg-white/5 transition-colors">
                    <TableCell className="font-mono text-white/80">#{ticket.ticketNumber}</TableCell>
                    <TableCell className="font-medium text-white">{ticket.username}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className={`
                        ${ticket.status === 'open' ? 'border-green-500/30 text-green-400 bg-green-500/10' : 'border-gray-500/30 text-gray-400 bg-gray-500/10'}
                      `}>
                        {ticket.status.toUpperCase()}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-white/80">{ticket.panelName || "Unknown"}</TableCell>
                    <TableCell className="text-white/60">{ticket.claimedByUsername || "-"}</TableCell>
                    <TableCell className="text-right text-white/60">
                      {format(new Date(ticket.createdAt), 'MMM d, yyyy HH:mm')}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>
      </ServerLayout>
    </div>
  );
}
