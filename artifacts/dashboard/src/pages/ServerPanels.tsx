import { ServerLayout } from "@/components/layout/ServerLayout";
import { Navbar } from "@/components/layout/Navbar";
import { useParams } from "wouter";
import { useGetGuildPanels, useCreatePanel, useDeletePanel, getGetGuildPanelsQueryKey } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus, Trash2, Send } from "lucide-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";

const panelSchema = z.object({
  name: z.string().min(1, "Name is required"),
  embedTitle: z.string().min(1, "Embed Title is required"),
  embedDescription: z.string().min(1, "Description is required"),
  embedColor: z.string().min(1, "Color is required"),
  buttonText: z.string().min(1, "Button text is required"),
  buttonStyle: z.enum(["primary", "secondary", "success", "danger"]),
  welcomeMessage: z.string().optional(),
});

export function ServerPanels() {
  const { guildId } = useParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  
  const { data: panels, isLoading } = useGetGuildPanels(guildId || "", { query: { enabled: !!guildId } });
  const createPanel = useCreatePanel();
  const deletePanel = useDeletePanel();

  const form = useForm<z.infer<typeof panelSchema>>({
    resolver: zodResolver(panelSchema),
    defaultValues: {
      name: "",
      embedTitle: "Open a Ticket",
      embedDescription: "Click the button below to open a ticket.",
      embedColor: "#5865F2",
      buttonText: "Open Ticket",
      buttonStyle: "primary",
      welcomeMessage: "Welcome! Support will be with you shortly."
    }
  });

  if (!guildId) return null;

  const onSubmit = (data: z.infer<typeof panelSchema>) => {
    createPanel.mutate({ guildId, data }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
        setOpen(false);
        form.reset();
        toast({ title: "Panel created", description: "Ticket panel has been saved." });
      },
      onError: (err) => {
        toast({ title: "Error", description: "Failed to create panel.", variant: "destructive" });
      }
    });
  };

  const handleDelete = (panelId: number) => {
    if (confirm("Are you sure you want to delete this panel?")) {
      deletePanel.mutate({ guildId, panelId }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
          toast({ title: "Panel deleted" });
        }
      });
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Navbar />
      <ServerLayout guildId={guildId}>
        <div className="flex justify-between items-center mb-8">
          <div>
            <h1 className="text-3xl font-display font-bold text-white">Ticket Panels</h1>
            <p className="text-muted-foreground">Create and manage your ticket embeds.</p>
          </div>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button className="rounded-xl shadow-lg bg-primary text-white hover:bg-primary/90">
                <Plus className="mr-2 h-4 w-4" /> Create Panel
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[600px] glass-panel border-white/10 text-white max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create New Ticket Panel</DialogTitle>
                <DialogDescription className="text-white/60">Configure the embed that users will interact with to open tickets.</DialogDescription>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 py-4">
                  <FormField control={form.control} name="name" render={({ field }) => (
                    <FormItem><FormLabel>Internal Name</FormLabel><FormControl><Input className="bg-black/20 border-white/10" {...field} /></FormControl><FormMessage/></FormItem>
                  )} />
                  <FormField control={form.control} name="embedTitle" render={({ field }) => (
                    <FormItem><FormLabel>Embed Title</FormLabel><FormControl><Input className="bg-black/20 border-white/10" {...field} /></FormControl><FormMessage/></FormItem>
                  )} />
                  <FormField control={form.control} name="embedDescription" render={({ field }) => (
                    <FormItem><FormLabel>Embed Description</FormLabel><FormControl><Textarea className="bg-black/20 border-white/10" {...field} /></FormControl><FormMessage/></FormItem>
                  )} />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField control={form.control} name="embedColor" render={({ field }) => (
                      <FormItem><FormLabel>Embed Color (Hex)</FormLabel><FormControl>
                        <div className="flex gap-2">
                          <Input type="color" className="w-12 p-1 h-10 bg-black/20 border-white/10" {...field} />
                          <Input className="bg-black/20 border-white/10 font-mono flex-1" {...field} />
                        </div>
                      </FormControl><FormMessage/></FormItem>
                    )} />
                    <FormField control={form.control} name="buttonStyle" render={({ field }) => (
                      <FormItem><FormLabel>Button Style</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl><SelectTrigger className="bg-black/20 border-white/10"><SelectValue placeholder="Select style" /></SelectTrigger></FormControl>
                          <SelectContent className="bg-card border-white/10 text-white">
                            <SelectItem value="primary">Primary (Blurple)</SelectItem>
                            <SelectItem value="secondary">Secondary (Gray)</SelectItem>
                            <SelectItem value="success">Success (Green)</SelectItem>
                            <SelectItem value="danger">Danger (Red)</SelectItem>
                          </SelectContent>
                        </Select>
                      <FormMessage/></FormItem>
                    )} />
                  </div>
                  <FormField control={form.control} name="buttonText" render={({ field }) => (
                    <FormItem><FormLabel>Button Text</FormLabel><FormControl><Input className="bg-black/20 border-white/10" {...field} /></FormControl><FormMessage/></FormItem>
                  )} />
                  <FormField control={form.control} name="welcomeMessage" render={({ field }) => (
                    <FormItem><FormLabel>Welcome Message (Inside Ticket)</FormLabel><FormControl><Textarea className="bg-black/20 border-white/10" {...field} /></FormControl><FormMessage/></FormItem>
                  )} />
                  <Button type="submit" disabled={createPanel.isPending} className="w-full mt-4 bg-primary text-white font-bold">
                    {createPanel.isPending ? "Creating..." : "Save Panel"}
                  </Button>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1,2,3].map(i => <div key={i} className="h-48 rounded-2xl bg-card border border-white/5 animate-pulse"></div>)}
          </div>
        ) : panels?.length === 0 ? (
          <div className="text-center py-20 glass-panel rounded-3xl">
            <SquareStack className="h-12 w-12 text-muted-foreground mx-auto mb-4 opacity-50" />
            <h3 className="text-xl font-bold text-white mb-2">No panels configured</h3>
            <p className="text-muted-foreground mb-6">Create your first ticket panel to allow members to open tickets.</p>
            <Button onClick={() => setOpen(true)} variant="outline" className="border-white/10 hover:bg-white/5 text-white">
              Create Panel
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {panels?.map((panel) => (
              <div key={panel.id} className="glass-panel border-white/5 rounded-3xl p-6 flex flex-col group hover-elevate">
                <div className="flex justify-between items-start mb-4">
                  <h3 className="text-xl font-bold text-white truncate pr-4">{panel.name}</h3>
                  <div className="flex items-center gap-2">
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-white hover:bg-white/10">
                      <Send className="h-4 w-4" />
                    </Button>
                    <Button onClick={() => handleDelete(panel.id)} variant="ghost" size="icon" className="h-8 w-8 text-red-400 hover:text-red-300 hover:bg-red-400/10">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
                
                {/* Embed Preview */}
                <div className="bg-[#2B2D31] rounded-lg border-l-4 p-4 mb-4 mt-2 shadow-inner" style={{ borderLeftColor: panel.embedColor }}>
                  <h4 className="font-semibold text-white text-sm mb-1">{panel.embedTitle}</h4>
                  <p className="text-xs text-zinc-300 line-clamp-3">{panel.embedDescription}</p>
                  <div className="mt-3">
                    <div className={`inline-block px-4 py-1.5 rounded-md text-xs font-medium text-white
                      ${panel.buttonStyle === 'primary' ? 'bg-[#5865F2]' : 
                        panel.buttonStyle === 'success' ? 'bg-[#23A559]' : 
                        panel.buttonStyle === 'danger' ? 'bg-[#DA373C]' : 'bg-[#4E5058]'}`}
                    >
                      {panel.buttonText}
                    </div>
                  </div>
                </div>

                <div className="mt-auto pt-4 border-t border-white/5 flex justify-between items-center text-sm">
                  <span className="text-muted-foreground">Style: <span className="text-white capitalize">{panel.buttonStyle}</span></span>
                  <span className="text-muted-foreground">{panel.ticketCount} Tickets</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </ServerLayout>
    </div>
  );
}
