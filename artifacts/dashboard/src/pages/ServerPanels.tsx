import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams } from "wouter";
import {
  useGetGuildPanels,
  useCreatePanel,
  useDeletePanel,
  getGetGuildPanelsQueryKey,
  useGetGuildChannels,
} from "@workspace/api-client-react";
import { useState, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Send, LayoutTemplate, Pencil, Image, X } from "lucide-react";

const BASE = import.meta.env.BASE_URL.replace(/\/$/, "");

/* ── Category definitions ──────────────────────────────────────────────────── */
const ALL_CATEGORIES = [
  { key: "support",     label: "🎟️ Support Ticket" },
  { key: "buyrank",     label: "💰 Buy Rank"         },
  { key: "partnership", label: "🤝 Partnership"       },
  { key: "complaint",   label: "⚠️ Complaint"        },
] as const;
type CategoryKey = typeof ALL_CATEGORIES[number]["key"];

/* ── Default form state ─────────────────────────────────────────────────────  */
const defaultForm = () => ({
  name:              "",
  embedTitle:        "🎫 Support System",
  embedDescription:  "Click a button below to open a ticket.",
  embedColor:        "#7c3aed",
  embedImageUrl:     "",
  embedThumbnailUrl: "",
  footerText:        "",
  buttonText:        "Open Ticket",
  buttonStyle:       "primary" as "primary" | "secondary" | "success" | "danger",
  enabledCategories: ["support", "buyrank", "partnership", "complaint"] as string[],
  allowUserDelete:   false,
  welcomeMessage:    "Welcome! A staff member will be with you shortly.",
});

/* ── Discord embed preview ──────────────────────────────────────────────────  */
function EmbedPreview({
  title, description, color, imageUrl, thumbnailUrl, footerText, categories,
}: {
  title: string; description: string; color: string;
  imageUrl?: string; thumbnailUrl?: string; footerText?: string;
  categories: string[];
}) {
  const catLabels = ALL_CATEGORIES.filter(c => categories.includes(c.key));
  const btnColors: Record<string, string> = {
    support: "#57F287", buyrank: "#5865F2", partnership: "#4f5660", complaint: "#ED4245",
  };

  return (
    <div className="bg-[#2b2d31] rounded-lg overflow-hidden text-sm font-sans">
      <div className="flex gap-3 p-3.5">
        <div className="w-1 rounded-full shrink-0 self-stretch" style={{ backgroundColor: color }} />
        <div className="min-w-0 flex-1">
          {thumbnailUrl && (
            <img src={thumbnailUrl} alt="thumbnail" className="float-right w-12 h-12 rounded-lg object-cover ml-3 mb-1" onError={e => (e.currentTarget.style.display = "none")} />
          )}
          <p className="font-semibold text-white truncate">{title || "Panel Title"}</p>
          <p className="text-xs text-zinc-400 mt-1 leading-relaxed line-clamp-2">{description || "Panel description."}</p>
          {imageUrl && (
            <img src={imageUrl} alt="embed" className="mt-2 rounded-lg w-full max-h-24 object-cover" onError={e => (e.currentTarget.style.display = "none")} />
          )}
          {catLabels.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {catLabels.map(c => (
                <span key={c.key} className="px-2 py-0.5 rounded text-[11px] font-medium text-white"
                  style={{ backgroundColor: btnColors[c.key] ?? "#5865F2" }}>
                  {c.label}
                </span>
              ))}
            </div>
          )}
          {footerText && <p className="mt-2 text-[10px] text-zinc-500 border-t border-zinc-600/40 pt-1">{footerText}</p>}
        </div>
      </div>
    </div>
  );
}

/* ── Shared form modal ──────────────────────────────────────────────────────  */
function PanelFormModal({
  title, form, setForm, onCancel, onSubmit, isPending, submitLabel,
}: {
  title: string;
  form: ReturnType<typeof defaultForm>;
  setForm: React.Dispatch<React.SetStateAction<ReturnType<typeof defaultForm>>>;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
  submitLabel: string;
}) {
  const inputCls = "w-full h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition";

  const toggleCat = (key: string) => {
    setForm(f => ({
      ...f,
      enabledCategories: f.enabledCategories.includes(key)
        ? f.enabledCategories.filter(k => k !== key)
        : [...f.enabledCategories, key],
    }));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-xl bg-card border border-white/10 rounded-xl shadow-2xl max-h-[92vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8 shrink-0">
          <div>
            <h2 className="font-semibold text-white text-sm">{title}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Configure the embed that users will see.</p>
          </div>
          <button onClick={onCancel} className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors text-muted-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-5 space-y-6">

          {/* Internal Name */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Internal Name <span className="text-red-400">*</span></label>
            <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. main-panel" className={inputCls} />
          </div>

          {/* ── Embed Content ── */}
          <div>
            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 mb-3">Embed Content</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Title</label>
                <input value={form.embedTitle} onChange={e => setForm(f => ({ ...f, embedTitle: e.target.value }))}
                  placeholder="🎫 Support System" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Description</label>
                <textarea rows={2} value={form.embedDescription}
                  onChange={e => setForm(f => ({ ...f, embedDescription: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-white/8 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary/40 transition resize-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Embed Color</label>
                <div className="flex gap-2">
                  <input type="color" value={form.embedColor} onChange={e => setForm(f => ({ ...f, embedColor: e.target.value }))}
                    className="w-10 h-9 p-1 rounded-lg bg-background border border-white/8 cursor-pointer" />
                  <input value={form.embedColor} onChange={e => setForm(f => ({ ...f, embedColor: e.target.value }))}
                    className="flex-1 h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-primary/40 transition" />
                </div>
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1.5">
                  <Image className="w-3.5 h-3.5" /> Image URL
                  <span className="text-muted-foreground/50 font-normal">(large image in embed body)</span>
                </label>
                <input value={form.embedImageUrl} onChange={e => setForm(f => ({ ...f, embedImageUrl: e.target.value }))}
                  placeholder="https://example.com/banner.png" className={inputCls} />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1.5">
                  <Image className="w-3.5 h-3.5" /> Thumbnail URL
                  <span className="text-muted-foreground/50 font-normal">(small image, top-right)</span>
                </label>
                <input value={form.embedThumbnailUrl} onChange={e => setForm(f => ({ ...f, embedThumbnailUrl: e.target.value }))}
                  placeholder="https://example.com/icon.png" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Footer Text</label>
                <input value={form.footerText} onChange={e => setForm(f => ({ ...f, footerText: e.target.value }))}
                  placeholder="FrostPanel • Support System" className={inputCls} />
              </div>
            </div>
          </div>

          {/* ── Category Buttons ── */}
          <div>
            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 mb-1">Categories</p>
            <p className="text-xs text-muted-foreground mb-3">Select which ticket categories appear as buttons on this panel.</p>
            <div className="space-y-2">
              {ALL_CATEGORIES.map(cat => {
                const checked = form.enabledCategories.includes(cat.key);
                return (
                  <label key={cat.key} className={`flex items-center gap-3 px-3 py-2.5 rounded-lg border cursor-pointer transition-all ${
                    checked ? "border-primary/40 bg-primary/8" : "border-white/8 bg-white/[0.02] hover:border-white/15"
                  }`}>
                    <input type="checkbox" className="hidden" checked={checked} onChange={() => toggleCat(cat.key)} />
                    <div className={`w-4 h-4 rounded flex items-center justify-center border transition-all shrink-0 ${
                      checked ? "bg-primary border-primary" : "border-white/20"
                    }`}>
                      {checked && <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 10 10"><path d="M1.5 5l2.5 2.5 4.5-4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>}
                    </div>
                    <span className="text-sm text-white">{cat.label}</span>
                    {checked && <span className="ml-auto text-[10px] text-primary font-medium">enabled</span>}
                  </label>
                );
              })}
            </div>
            {form.enabledCategories.length === 0 && (
              <p className="text-xs text-amber-400/80 mt-2">Select at least one category.</p>
            )}
          </div>

          {/* ── Ticket Settings ── */}
          <div>
            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 mb-3">Ticket Settings</p>
            <div className="space-y-3">
              <label className="flex items-center justify-between gap-4 px-3 py-3 rounded-lg border border-white/8 bg-white/[0.02] cursor-pointer hover:border-white/15 transition-colors">
                <div>
                  <p className="text-sm text-white font-medium">Allow users to delete tickets</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Ticket openers can permanently delete their own ticket.</p>
                </div>
                <div className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${form.allowUserDelete ? "bg-primary" : "bg-white/10"}`}
                  onClick={() => setForm(f => ({ ...f, allowUserDelete: !f.allowUserDelete }))}>
                  <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${form.allowUserDelete ? "translate-x-4" : "translate-x-0.5"}`} />
                </div>
              </label>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Welcome Message</label>
                <textarea rows={2} value={form.welcomeMessage}
                  onChange={e => setForm(f => ({ ...f, welcomeMessage: e.target.value }))}
                  placeholder="Welcome! A staff member will be with you shortly."
                  className="w-full px-3 py-2 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition resize-none" />
              </div>
            </div>
          </div>

          {/* ── Live Preview ── */}
          <div>
            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 mb-2">Discord Preview</p>
            <EmbedPreview
              title={form.embedTitle}
              description={form.embedDescription}
              color={form.embedColor}
              imageUrl={form.embedImageUrl}
              thumbnailUrl={form.embedThumbnailUrl}
              footerText={form.footerText}
              categories={form.enabledCategories}
            />
          </div>

        </form>

        {/* Footer actions */}
        <div className="flex gap-3 px-5 py-4 border-t border-white/8 shrink-0">
          <button type="button" onClick={onCancel}
            className="flex-1 py-2.5 rounded-lg border border-white/10 text-white text-sm hover:bg-white/5 transition-colors">
            Cancel
          </button>
          <button type="submit" form="panel-form" disabled={isPending || form.enabledCategories.length === 0}
            className="flex-1 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors disabled:opacity-60"
            onClick={onSubmit as any}>
            {isPending ? "Saving…" : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════════
   Main Page
══════════════════════════════════════════════════════════════════════════════ */
export function ServerPanels() {
  const { guildId } = useParams();
  const queryClient = useQueryClient();
  const { toast }   = useToast();

  const [showCreate, setShowCreate]           = useState(false);
  const [editPanel, setEditPanel]             = useState<any | null>(null);
  const [sendModalPanel, setSendModalPanel]   = useState<any | null>(null);
  const [sendChannelId, setSendChannelId]     = useState("");
  const [isSending, setIsSending]             = useState(false);
  const [isSavingEdit, setIsSavingEdit]       = useState(false);

  const [createForm, setCreateForm] = useState(defaultForm);
  const [editForm,   setEditForm]   = useState(defaultForm);

  const { data: panels, isLoading } = useGetGuildPanels(guildId || "", { query: { enabled: !!guildId } });
  const { data: channels }          = useGetGuildChannels(guildId || "", { query: { enabled: !!guildId } });
  const createPanel = useCreatePanel();
  const deletePanel = useDeletePanel();

  if (!guildId) return null;

  /* ── Create ── */
  const onCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createPanel.mutate({
      guildId,
      data: {
        ...createForm,
        embedImageUrl:     createForm.embedImageUrl     || null,
        embedThumbnailUrl: createForm.embedThumbnailUrl || null,
        footerText:        createForm.footerText        || null,
        welcomeMessage:    createForm.welcomeMessage    || null,
      } as any,
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
        setShowCreate(false);
        setCreateForm(defaultForm);
        toast({ title: "Panel created", description: "Ticket panel has been saved." });
      },
      onError: () => toast({ title: "Error", description: "Failed to create panel.", variant: "destructive" }),
    });
  };

  /* ── Edit open ── */
  const openEdit = (panel: any) => {
    setEditForm({
      name:              panel.name              ?? "",
      embedTitle:        panel.embedTitle        ?? "",
      embedDescription:  panel.embedDescription  ?? "",
      embedColor:        panel.embedColor        ?? "#7c3aed",
      embedImageUrl:     panel.embedImageUrl     ?? "",
      embedThumbnailUrl: panel.embedThumbnailUrl ?? "",
      footerText:        panel.footerText        ?? "",
      buttonText:        panel.buttonText        ?? "Open Ticket",
      buttonStyle:       panel.buttonStyle       ?? "primary",
      enabledCategories: panel.enabledCategories ?? ["support", "buyrank", "partnership", "complaint"],
      allowUserDelete:   panel.allowUserDelete   ?? false,
      welcomeMessage:    panel.welcomeMessage    ?? "",
    });
    setEditPanel(panel);
  };

  /* ── Edit save ── */
  const onEditSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEdit(true);
    try {
      const res = await fetch(`${BASE}/api/guilds/${guildId}/panels/${editPanel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          ...editForm,
          embedImageUrl:     editForm.embedImageUrl     || null,
          embedThumbnailUrl: editForm.embedThumbnailUrl || null,
          footerText:        editForm.footerText        || null,
          welcomeMessage:    editForm.welcomeMessage    || null,
        }),
      });
      if (!res.ok) throw new Error("Failed to update");
      queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
      setEditPanel(null);
      toast({ title: "Panel updated", description: "Changes have been saved." });
    } catch {
      toast({ title: "Error", description: "Failed to update panel.", variant: "destructive" });
    } finally {
      setIsSavingEdit(false);
    }
  }, [guildId, editPanel, editForm, queryClient, toast]);

  /* ── Delete ── */
  const handleDelete = (panelId: number) => {
    if (!confirm("Delete this panel?")) return;
    deletePanel.mutate({ guildId, panelId }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
        toast({ title: "Panel deleted" });
      },
    });
  };

  /* ── Send ── */
  const handleSend = async () => {
    if (!sendModalPanel || !sendChannelId) return;
    setIsSending(true);
    try {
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

  const textChannels = (channels as any)?.text ?? [];

  /* ── Panel card ── */
  const PanelCard = ({ panel }: { panel: any }) => {
    const cats = (panel.enabledCategories ?? []) as string[];
    return (
      <div className="rounded-xl border border-white/8 bg-card p-5 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-white truncate">{panel.name}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{panel.ticketCount} ticket{panel.ticketCount !== 1 ? "s" : ""} opened</p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button onClick={() => openEdit(panel)}
              className="w-8 h-8 rounded-lg bg-white/5 flex items-center justify-center text-muted-foreground hover:bg-primary/15 hover:text-primary transition-colors">
              <Pencil className="w-3.5 h-3.5" />
            </button>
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

        {/* Discord embed preview */}
        <EmbedPreview
          title={panel.embedTitle}
          description={panel.embedDescription}
          color={panel.embedColor}
          imageUrl={panel.embedImageUrl}
          thumbnailUrl={panel.embedThumbnailUrl}
          footerText={panel.footerText}
          categories={cats}
        />

        {/* Flags */}
        <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/[0.04]">
          {panel.embedImageUrl     && <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">Image</span>}
          {panel.embedThumbnailUrl && <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">Thumbnail</span>}
          {panel.allowUserDelete   && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20">User Delete</span>}
          {cats.length < 4         && <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/5 text-muted-foreground border border-white/8">{cats.length} categories</span>}
        </div>
      </div>
    );
  };

  return (
    <ServerLayout guildId={guildId}>
      {/* Page header */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Ticket Panels</h1>
          <p className="text-muted-foreground text-sm">Create, configure, and send embed panels with ticket category buttons.</p>
        </div>
        <button onClick={() => { setCreateForm(defaultForm); setShowCreate(true); }}
          className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors shadow shadow-primary/20">
          <Plus className="w-4 h-4" /> New Panel
        </button>
      </div>

      {/* Built-in /panel info banner */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 mb-6 flex gap-3 items-start">
        <LayoutTemplate className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div>
          <p className="text-sm font-semibold text-white mb-1">Built-in /panel Command</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Your bot includes a built-in <code className="text-primary">/panel</code> (admin-only) that sends a green embed with all 4 category buttons. 
            Use the panels below to create fully custom embeds with specific categories, images, and per-panel settings.
          </p>
        </div>
      </div>

      {/* Panel grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1,2,3].map(i => <div key={i} className="h-52 rounded-xl bg-white/5 animate-pulse" />)}
        </div>
      ) : (panels?.length ?? 0) === 0 ? (
        <div className="rounded-xl border border-white/8 bg-card py-16 text-center">
          <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center mx-auto mb-4">
            <LayoutTemplate className="w-6 h-6 text-muted-foreground" />
          </div>
          <h3 className="font-semibold text-white mb-1">No custom panels yet</h3>
          <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">Create a custom ticket embed panel with specific categories and images.</p>
          <button onClick={() => { setCreateForm(defaultForm); setShowCreate(true); }}
            className="px-4 py-2 rounded-lg border border-white/10 text-white text-sm hover:bg-white/5 transition-colors">
            Create Panel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {panels?.map((panel: any) => <PanelCard key={panel.id} panel={panel} />)}
        </div>
      )}

      {/* ── Create Modal ── */}
      {showCreate && (
        <PanelFormModal
          title="Create Custom Panel"
          form={createForm}
          setForm={setCreateForm}
          onCancel={() => setShowCreate(false)}
          onSubmit={onCreateSubmit}
          isPending={createPanel.isPending}
          submitLabel="Create Panel"
        />
      )}

      {/* ── Edit Modal ── */}
      {editPanel && (
        <PanelFormModal
          title={`Edit — ${editPanel.name}`}
          form={editForm}
          setForm={setEditForm}
          onCancel={() => setEditPanel(null)}
          onSubmit={onEditSubmit}
          isPending={isSavingEdit}
          submitLabel="Save Changes"
        />
      )}

      {/* ── Send Modal ── */}
      {sendModalPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={() => setSendModalPanel(null)} />
          <div className="relative z-10 w-full max-w-sm bg-card border border-white/10 rounded-xl shadow-2xl p-5">
            <h2 className="font-semibold text-white mb-1">Send Panel</h2>
            <p className="text-xs text-muted-foreground mb-4">Choose a channel to send "{sendModalPanel.name}" to.</p>
            <select value={sendChannelId} onChange={e => setSendChannelId(e.target.value)}
              className="w-full h-10 px-3 rounded-lg bg-background border border-white/8 text-sm text-white mb-4 focus:outline-none focus:ring-2 focus:ring-primary/40">
              <option value="">— Select a channel —</option>
              {textChannels.map((c: any) => (
                <option key={c.id} value={c.id}>#{c.name}</option>
              ))}
            </select>
            <div className="flex gap-3">
              <button onClick={() => setSendModalPanel(null)}
                className="flex-1 py-2.5 rounded-lg border border-white/10 text-white text-sm hover:bg-white/5 transition-colors">
                Cancel
              </button>
              <button onClick={handleSend} disabled={!sendChannelId || isSending}
                className="flex-1 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors disabled:opacity-60">
                {isSending ? "Sending…" : "Send Panel"}
              </button>
            </div>
          </div>
        </div>
      )}
    </ServerLayout>
  );
}
