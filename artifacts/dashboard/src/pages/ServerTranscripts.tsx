import { ServerLayout } from "@/components/layout/ServerLayout";
import { Navbar } from "@/components/layout/Navbar";
import { useParams } from "wouter";
import { useGetGuildTranscripts } from "@workspace/api-client-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { FileText, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "date-fns";

export function ServerTranscripts() {
  const { guildId } = useParams();
  if (!guildId) return null;

  const { data, isLoading } = useGetGuildTranscripts(guildId, { limit: 50 });

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <ServerLayout guildId={guildId}>
        <div className="mb-8">
          <h1 className="text-3xl font-display font-bold text-white mb-2">Transcripts</h1>
          <p className="text-muted-foreground">Access saved HTML transcripts from closed tickets.</p>
        </div>

        <div className="glass-panel border-white/5 bg-card/40 rounded-3xl overflow-hidden">
          {isLoading ? (
            <div className="p-8 space-y-4">
              {[1,2,3,4,5].map(i => <div key={i} className="h-12 bg-white/5 rounded-xl animate-pulse"></div>)}
            </div>
          ) : data?.transcripts.length === 0 ? (
             <div className="text-center py-20 text-muted-foreground">
               <FileText className="h-12 w-12 mx-auto mb-4 opacity-20" />
               <p className="text-lg">No transcripts available yet.</p>
               <p className="text-sm mt-1 opacity-70">Transcripts are generated when a ticket is closed.</p>
             </div>
          ) : (
            <Table>
              <TableHeader className="bg-black/20 hover:bg-black/20">
                <TableRow className="border-white/5">
                  <TableHead className="text-muted-foreground font-semibold">Ticket ID</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">User</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">Panel</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">Messages</TableHead>
                  <TableHead className="text-muted-foreground font-semibold">Saved On</TableHead>
                  <TableHead className="text-right text-muted-foreground font-semibold">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.transcripts.map((transcript) => (
                  <TableRow key={transcript.id} className="border-white/5 hover:bg-white/5 transition-colors group">
                    <TableCell className="font-mono text-white/80">#{transcript.ticketNumber}</TableCell>
                    <TableCell className="font-medium text-white">{transcript.username}</TableCell>
                    <TableCell className="text-white/80">{transcript.panelName || "Unknown"}</TableCell>
                    <TableCell className="text-white/60">{transcript.messageCount}</TableCell>
                    <TableCell className="text-white/60">
                      {format(new Date(transcript.createdAt), 'MMM d, yyyy HH:mm')}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button variant="ghost" size="sm" className="text-primary hover:text-primary hover:bg-primary/10 opacity-0 group-hover:opacity-100 transition-opacity">
                        <Download className="h-4 w-4 mr-2" /> Download
                      </Button>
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
