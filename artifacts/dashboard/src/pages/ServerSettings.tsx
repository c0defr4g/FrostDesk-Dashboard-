import { ServerLayout } from "@/components/layout/ServerLayout";
import { Navbar } from "@/components/layout/Navbar";
import { useParams } from "wouter";
import { useGetGuildSettings, useUpdateGuildSettings, getGetGuildSettingsQueryKey, useGetGuildChannels } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const settingsSchema = z.object({
  logChannelId: z.string().nullable(),
  transcriptChannelId: z.string().nullable(),
  maxOpenTickets: z.coerce.number().min(1).max(50),
  allowUserClose: z.boolean(),
  ticketNameFormat: z.string().min(1),
});

export function ServerSettings() {
  const { guildId } = useParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  
  const { data: settings, isLoading } = useGetGuildSettings(guildId || "", { query: { enabled: !!guildId } });
  const { data: channels } = useGetGuildChannels(guildId || "", { query: { enabled: !!guildId } });
  const updateSettings = useUpdateGuildSettings();

  const form = useForm<z.infer<typeof settingsSchema>>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      logChannelId: null,
      transcriptChannelId: null,
      maxOpenTickets: 1,
      allowUserClose: true,
      ticketNameFormat: "ticket-{number}"
    }
  });

  useEffect(() => {
    if (settings) {
      form.reset({
        logChannelId: settings.logChannelId || null,
        transcriptChannelId: settings.transcriptChannelId || null,
        maxOpenTickets: settings.maxOpenTickets,
        allowUserClose: settings.allowUserClose,
        ticketNameFormat: settings.ticketNameFormat,
      });
    }
  }, [settings, form]);

  if (!guildId) return null;

  const onSubmit = (data: z.infer<typeof settingsSchema>) => {
    updateSettings.mutate({ guildId, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildSettingsQueryKey(guildId) });
        toast({ title: "Settings saved", description: "Your server settings have been updated successfully." });
      },
      onError: () => {
        toast({ title: "Error", description: "Failed to update settings.", variant: "destructive" });
      }
    });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <ServerLayout guildId={guildId}>
        <div className="max-w-4xl">
          <h1 className="text-3xl font-display font-bold text-white mb-2">Server Settings</h1>
          <p className="text-muted-foreground mb-8">Configure core ticket behaviors and logging channels.</p>

          {isLoading ? (
            <div className="space-y-6">
              <div className="h-64 rounded-2xl bg-card border border-white/5 animate-pulse"></div>
            </div>
          ) : (
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
                
                <Card className="glass-panel border-white/5 bg-card/40">
                  <CardHeader>
                    <CardTitle className="text-white text-xl">Channel Configuration</CardTitle>
                    <CardDescription className="text-muted-foreground">Where should the bot send logs and transcripts?</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <FormField control={form.control} name="logChannelId" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-white">Action Log Channel</FormLabel>
                        <Select onValueChange={(val) => field.onChange(val === "none" ? null : val)} value={field.value || "none"}>
                          <FormControl>
                            <SelectTrigger className="bg-black/20 border-white/10 text-white h-12 rounded-xl">
                              <SelectValue placeholder="Select a channel" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="bg-card border-white/10 text-white max-h-64">
                            <SelectItem value="none">None</SelectItem>
                            {channels?.text.map(c => (
                              <SelectItem key={c.id} value={c.id}># {c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormDescription>Receives embeds when tickets are opened/closed/claimed.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />

                    <FormField control={form.control} name="transcriptChannelId" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-white">Transcript Channel</FormLabel>
                        <Select onValueChange={(val) => field.onChange(val === "none" ? null : val)} value={field.value || "none"}>
                          <FormControl>
                            <SelectTrigger className="bg-black/20 border-white/10 text-white h-12 rounded-xl">
                              <SelectValue placeholder="Select a channel" />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent className="bg-card border-white/10 text-white max-h-64">
                            <SelectItem value="none">None</SelectItem>
                            {channels?.text.map(c => (
                              <SelectItem key={c.id} value={c.id}># {c.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <FormDescription>Receives HTML files of ticket history when closed.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />
                  </CardContent>
                </Card>

                <Card className="glass-panel border-white/5 bg-card/40">
                  <CardHeader>
                    <CardTitle className="text-white text-xl">Ticket Rules</CardTitle>
                    <CardDescription className="text-muted-foreground">General rules for ticket generation and lifecycles.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-6">
                    <FormField control={form.control} name="ticketNameFormat" render={({ field }) => (
                      <FormItem>
                        <FormLabel className="text-white">Ticket Name Format</FormLabel>
                        <FormControl>
                          <Input className="bg-black/20 border-white/10 text-white h-12 rounded-xl" {...field} />
                        </FormControl>
                        <FormDescription>Use {"{number}"} for ticket ID and {"{username}"} for creator's name.</FormDescription>
                        <FormMessage />
                      </FormItem>
                    )} />

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <FormField control={form.control} name="maxOpenTickets" render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-white">Max Open Tickets Per User</FormLabel>
                          <FormControl>
                            <Input type="number" className="bg-black/20 border-white/10 text-white h-12 rounded-xl" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )} />

                      <FormField control={form.control} name="allowUserClose" render={({ field }) => (
                        <FormItem className="flex flex-row items-center justify-between rounded-xl border border-white/10 bg-black/20 p-4 h-[84px] mt-2">
                          <div className="space-y-0.5">
                            <FormLabel className="text-white">Allow User to Close</FormLabel>
                            <FormDescription className="text-xs">Can creators close their own tickets?</FormDescription>
                          </div>
                          <FormControl>
                            <Switch checked={field.value} onCheckedChange={field.onChange} />
                          </FormControl>
                        </FormItem>
                      )} />
                    </div>
                  </CardContent>
                </Card>

                <Button type="submit" disabled={updateSettings.isPending} className="w-full md:w-auto px-8 h-12 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold shadow-lg shadow-primary/20 text-lg">
                  {updateSettings.isPending ? "Saving..." : "Save Settings"}
                </Button>
              </form>
            </Form>
          )}
        </div>
      </ServerLayout>
    </div>
  );
}
