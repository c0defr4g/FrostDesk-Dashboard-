import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams } from "wouter";
import { useGetGuildPanels, useCreatePanel, useDeletePanel, getGetGuildPanelsQueryKey, useGetGuildChannels } from "@workspace/api-client-react";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Send, LayoutTemplate } from "lucide-react";

const CATEGORIES = [
  { key: "support",     label: "🎟️ Support Ticket",  color: "#57F287" },
  { key: "buyrank",     label: "💰 Buy Rank",          color: "#FEE75C" },
  { key: "partnership", label: "🤝 Partnership",        color: "#5865F2" },
  { key: "complaint",   label: "⚠️ Complaint",         color: "#ED4245" },
];

function PanelPreview({ title, description, color, button }: { title: string; description: string; color: string; button: string }) {
  return (
    <div className="bg-[#2b2d31] rounded-lg overflow-hidden">
      <div className="flex gap-3 p-4">
        <div className="w-1 rounded-full shrink-0" style={{ backgroundColor: color }} />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-white truncate">{title || "Panel Title"}</p>
          <p className="text-xs text-zinc-400 mt-1 line-clamp-2 leading-relaxed">{description || "Panel description will appear here."}</p>
          <div className="mt-3">
            <span className="inline-block px-3 py-1 rounded text-xs font-medium text-white" style={{ backgroundColor: color }}>
              {button || "Open Ticket"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ServerPanels() {
  const { guildId } = useParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [showCreate, setShowCreate] = useState(false);
  const [sendModalPanel, setSendModalPanel] = useState<any | null>(null);
  const [sendChannelId, setSendChannelId] = useState("");
  const [isSending, setIsSending] = useState(false);

  const [form, setForm] = useState({
    name: "",
    embedTitle: "🎫 Support System",
    embedDescription: "Click a button below to open a ticket.",
    embedColor: "#57F287",
    buttonText: "Open Ticket",
    buttonStyle: "success" as "primary" | "secondary" | "success" | "danger",
    welcomeMessage: "Welcome! A staff member will be with you shortly.",
  });

  const { data: panels, isLoading } = useGetGuildPanels(guildId || "", { query: { enabled: !!guildId } });
  const { data: channels } = useGetGuildChannels(guildId || "", { query: { enabled: !!guildId } });
  const createPanel = useCreatePanel();
  const deletePanel = useDeletePanel();

  if (!guildId) return null;

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createPanel.mutate({ guildId, data: form }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
        setShowCreate(false);
        setForm({ name: "", embedTitle: "🎫 Support System", embedDescription: "Click a button below to open a ticket.", embedColor: "#57F287", buttonText: "Open Ticket", buttonStyle: "success", welcomeMessage: "Welcome! A staff member will be with you shortly." });
        toast({ title: "Panel created", description: "Ticket panel has been saved." });
      },
      onError: () => toast({ title: "Error", description: "Failed to create panel.", variant: "destructive" }),
    });
  };

  const handleDelete = (panelId: number) => {
    if (!confirm("Delete this panel?")) return;
    deletePanel.mutate({ guildId, panelId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
        toast({ title: "Panel deleted" });
      },
    });
  };

  const handleSend = async () => {
    if (!sendModalPanel || !sendChannelId) return;
    setIsSending(true);
    try {
      const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");
      const res = await fetch(`${BASE}/api/guilds/${guildId}/panels/${sendModalPanel.id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ channelId: sendChannelId }),
      });
      if (!res.ok) throw new Error("Failed to send");
      toast({ title: "Panel sent!", description: "The embed was posted to the channel." });
      setSendModalPanel(null);
    } catch {
      toast({ title: "Error", description: "Could not send panel. Check bot permissions.", variant: "destructive" });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <ServerLayout guildId={guildId}>
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Ticket Panels</h1>
          <p className="text-muted-foreground text-sm">Create and send embed panels with ticket buttons.</p>
        </div>
        <button onClick={() => setShowCreate(true)}
          className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20">
          <Plus className="w-4 h-4" /> Create Panel
        </button>
      </div>

      {/* FrostPanel default panel info */}
      <div className="rounded-2xl border border-indigo-500/20 bg-indigo-500/5 p-4 mb-6 flex gap-3 items-start">
        <LayoutTemplate className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-white mb-1">Built-in /panel Command</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Your bot includes a built-in <code className="text-primary">/panel</code> (admin-only) that sends a green embed with 4 category buttons: 
            🎟️ Support, 💰 Buy Rank, 🤝 Partnership, ⚠️ Complaint. No setup needed — just run the slash command.
          </p>
          <div className="flex flex-wrap gap-2 mt-2.5">
            {CATEGORIES.map(c => (
              <span key={c.key} className="text-xs px-2 py-0.5 rounded-full border border-white/10 text-white/60">
                {c.label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1,2].map(i => <div key={i} className="h-52 rounded-2xl bg-white/5 animate-pulse" />)}
        </div>
      ) : (panels?.length ?? 0) === 0 ? (
        <div className="rounded-2xl border border-white/5 bg-[#0d0f1a] py-16 text-center">
          <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mx-auto mb-4">
            <LayoutTemplate className="w-6 h-6 text-muted-foreground" />
          </div>
          <h3 className="font-semibold text-white mb-1">No custom panels yet</h3>
          <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">Create a custom ticket embed panel to send to any channel.</p>
          <button onClick={() => setShowCreate(true)}
            className="px-4 py-2 rounded-xl border border-white/10 text-white text-sm hover:bg-white/5 transition-colors">
            Create Panel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {panels?.map(panel => (
            <div key={panel.id} className="rounded-2xl border border-white/5 bg-[#0d0f1a] p-5 flex flex-col">
              <div className="flex items-start justify-between mb-4">
                <h3 className="font-semibold text-white truncate pr-2">{panel.name}</h3>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button onClick={() => { setSendModalPanel(panel); setSendChannelId(""); }}
                    className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center text-primary hover:bg-primary/20 transition-colors">
                    <Send className="w-3.5 h-3.5" />
                  </button>
                  <button onClick={() => handleDelete(panel.id)}
                    className="w-8 h-8 rounded-lg bg-red-500/10 flex items-center justify-center text-red-400 hover:bg-red-500/20 transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <PanelPreview title={panel.embedTitle} description={panel.embedDescription} color={panel.embedColor} button={panel.buttonText} />
              <div className="mt-auto pt-4 border-t border-white/[0.04] text-xs text-muted-foreground mt-4 flex justify-between">
                <span>Style: <span className="text-white capitalize">{panel.buttonStyle}</span></span>
                <span>{panel.ticketCount} tickets</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Panel Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setShowCreate(false)} />
          <div className="relative z-10 w-full max-w-lg bg-[#0d0f1a] border border-white/10 rounded-2xl shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="p-5 border-b border-white/[0.05]">
              <h2 className="font-semibold text-white">Create Custom Panel</h2>
              <p className="text-xs text-muted-foreground mt-0.5">Configure the embed that users will see.</p>
            </div>
            <form onSubmit={onSubmit} className="p-5 space-y-4">
              {[
                { key: "name", label: "Internal Name", placeholder: "e.g. main-panel" },
                { key: "embedTitle", label: "Embed Title", placeholder: "🎫 Support System" },
                { key: "buttonText", label: "Button Text", placeholder: "Open Ticket" },
              ].map(f => (
                <div key={f.key}>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">{f.label}</label>
                  <input
                    required
                    value={(form as any)[f.key]}
                    onChange={e => setForm(prev => ({ ...prev, [f.key]: e.target.value }))}
                    placeholder={f.placeholder}
                    className="w-full h-10 px-3 rounded-xl bg-[#080a14] border border-white/5 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/50"
                  />
                </div>
              ))}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Description</label>
                <textarea
                  rows={2}
                  value={form.embedDescription}
                  onChange={e => setForm(prev => ({ ...prev, embedDescription: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#080a14] border border-white/5 text-sm text-white focus:outline-none focus:ring-1 focus:ring-primary/50 resize-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Embed Color</label>
                  <div className="flex gap-2">
                    <input type="color" value={form.embedColor}
                      onChange={e => setForm(prev => ({ ...prev, embedColor: e.target.value }))}
                      className="w-10 h-10 p-1 rounded-lg bg-[#080a14] border border-white/5 cursor-pointer" />
                    <input value={form.embedColor}
                      onChange={e => setForm(prev => ({ ...prev, embedColor: e.target.value }))}
                      className="flex-1 h-10 px-3 rounded-xl bg-[#080a14] border border-white/5 text-sm text-white font-mono focus:outline-none" />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Button Style</label>
                  <select value={form.buttonStyle}
                    onChange={e => setForm(prev => ({ ...prev, buttonStyle: e.target.value as any }))}
                    className="w-full h-10 px-3 rounded-xl bg-[#080a14] border border-white/5 text-sm text-white focus:outline-none">
                    <option value="primary">Primary (Blurple)</option>
                    <option value="secondary">Secondary (Gray)</option>
                    <option value="success">Success (Green)</option>
                    <option value="danger">Danger (Red)</option>
                  </select>
                </div>
              </div>

              {/* Preview */}
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Preview</label>
                <PanelPreview title={form.embedTitle} description={form.embedDescription} color={form.embedColor} button={form.buttonText} />
              </div>

              <div className="flex gap-3 pt-1">
                <button type="button" onClick={() => setShowCreate(false)}
                  className="flex-1 py-2.5 rounded-xl border border-white/10 text-white text-sm hover:bg-white/5 transition-colors">
                  Cancel
                </button>
                <button type="submit" disabled={createPanel.isPending}
                  className="flex-1 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60">
                  {createPanel.isPending ? "Creating…" : "Create Panel"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Modal */}
      {sendModalPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setSendModalPanel(null)} />
          <div className="relative z-10 w-full max-w-sm bg-[#0d0f1a] border border-white/10 rounded-2xl shadow-2xl p-5">
            <h2 className="font-semibold text-white mb-1">Send Panel</h2>
            <p className="text-xs text-muted-foreground mb-4">Choose a channel to send "{sendModalPanel.name}" to.</p>
            <select value={sendChannelId} onChange={e => setSendChannelId(e.target.value)}
              className="w-full h-10 px-3 rounded-xl bg-[#080a14] border border-white/5 text-sm text-white mb-4 focus:outline-none focus:ring-1 focus:ring-primary/50">
              <option value="">— Select a channel —</option>
              {channels?.text.map(c => (
                <option key={c.id} value={c.id}>#{c.name}</option>
              ))}
            </select>
            <div className="flex gap-3">
              <button onClick={() => setSendModalPanel(null)}
                className="flex-1 py-2.5 rounded-xl border border-white/10 text-white text-sm hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button onClick={handleSend} disabled={!sendChannelId || isSending}
                className="flex-1 py-2.5 rounded-xl bg-primary text-white text-sm font-semibold hover:bg-primary/90 transition-colors disabled:opacity-60">
                {isSending ? "Sending…" : "Send Panel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ServerLayout>
  );
}
