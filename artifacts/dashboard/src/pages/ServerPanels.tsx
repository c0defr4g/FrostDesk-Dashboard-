import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams } from "wouter";
import {
  useGetGuildPanels,
  useCreatePanel,
  useDeletePanel,
  getGetGuildPanelsQueryKey,
  useGetGuildChannels,
  useGetGuildRoles,
  useGetGuildSettings,
  useUpdateGuildSettings,
  getGetGuildSettingsQueryKey,
} from "@workspace/api-client-react";
import { useState, useCallback, useEffect, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Send, LayoutTemplate, Pencil, X, GripVertical, Image as ImageIcon, Settings2, ScrollText, Hash, Check, ChevronDown, ShieldCheck, Sliders } from "lucide-react";
import { Switch } from "@/components/ui/switch";

const BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/\$/, "");

/* ── Button config type ─────────────────────────────────────────────────────  */
interface PanelButton {
  id: string;
  label: string;
  style: "primary" | "secondary" | "success" | "danger";
  emoji: string;
  welcomeMessage: string;
  welcomeImageUrl: string;
  ticketCategoryId: string;
  closedCategoryId: string;
  staffRoleIds: string[];
}

const BUTTON_STYLES: { key: PanelButton["style"]; label: string; discordColor: string; bgClass: string }[] = [
  { key: "success",   label: "Green",  discordColor: "#57F287", bgClass: "bg-[#57F287]" },
  { key: "primary",   label: "Blue",   discordColor: "#5865F2", bgClass: "bg-[#5865F2]" },
  { key: "secondary", label: "Gray",   discordColor: "#4f545c", bgClass: "bg-[#4f545c]" },
  { key: "danger",    label: "Red",    discordColor: "#ED4245", bgClass: "bg-[#ED4245]" },
];

const styleColor: Record<PanelButton["style"], string> = {
  success:   "#57F287",
  primary:   "#5865F2",
  secondary: "#4f545c",
  danger:    "#ED4245",
};

function safeUUID(): string {
  try { return crypto.randomUUID(); } catch { return Math.random().toString(36).slice(2) + Date.now().toString(36); }
}

function newButton(): PanelButton {
  return { id: safeUUID(), label: "", style: "primary", emoji: "", welcomeMessage: "", welcomeImageUrl: "", ticketCategoryId: "", closedCategoryId: "", staffRoleIds: [] };
}

/* ── Default form ───────────────────────────────────────────────────────────  */
const defaultForm = () => ({
  name:              "",
  embedTitle:        "🎫 Support System",
  embedDescription:  "Click a button below to open a ticket. Our staff will assist you shortly.",
  embedColor:        "#7c3aed",
  embedImageUrl:     "",
  embedThumbnailUrl: "",
  footerText:        "",
  allowUserDelete:   false,
  claimEnabled:      false,
  buttons:           [newButton()] as PanelButton[],
});

/* ── Role multi-select ──────────────────────────────────────────────────────  */
function RoleMultiSelect({
  roles, value, onChange,
}: {
  roles: Array<{ id: string; name: string; color: number }>;
  value: string[];
  onChange: (v: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter(r => r !== id) : [...value, id]);

  const selected = roles.filter(r => value.includes(r.id));

  return (
    <div ref={ref} className="relative">
      {selected.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mb-2">
          {selected.map(r => (
            <span key={r.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-primary/20 text-primary text-[11px] font-medium">
              {r.name}
              <button type="button" onClick={() => toggle(r.id)} className="hover:text-white transition-colors">
                <X className="w-2.5 h-2.5" />
              </button>
            </span>
          ))}
        </div>
      )}
      <button type="button" onClick={() => setOpen(o => !o)}
        className="w-full h-9 px-3 rounded-lg bg-background border border-white/8 text-sm flex items-center justify-between hover:border-white/20 transition-colors">
        <span className={selected.length ? "text-white" : "text-muted-foreground"}>
          {selected.length ? `${selected.length} role${selected.length > 1 ? "s" : ""} selected` : "Select roles…"}
        </span>
        <ChevronDown className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="absolute top-full left-0 right-0 mt-1 z-50 bg-[#1a1a2e] border border-white/10 rounded-xl shadow-2xl max-h-52 overflow-y-auto">
          {roles.length === 0 && (
            <p className="px-3 py-3 text-xs text-muted-foreground text-center">No roles found</p>
          )}
          {roles.map(r => {
            const hex = r.color ? `#${r.color.toString(16).padStart(6, "0")}` : "#99aab5";
            const checked = value.includes(r.id);
            return (
              <button key={r.id} type="button" onClick={() => toggle(r.id)}
                className="w-full flex items-center gap-2.5 px-3 py-2 hover:bg-white/5 text-sm transition-colors">
                <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${checked ? "bg-primary border-primary" : "border-white/20"}`}>
                  {checked && <Check className="w-2.5 h-2.5 text-white" />}
                </div>
                <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                <span className="text-white truncate">{r.name}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ── Discord embed preview ──────────────────────────────────────────────────  */
function EmbedPreview({
  title, description, color, imageUrl, thumbnailUrl, footerText, buttons,
}: {
  title: string; description: string; color: string;
  imageUrl?: string; thumbnailUrl?: string; footerText?: string;
  buttons: PanelButton[];
}) {
  return (
    <div className="bg-[#2b2d31] rounded-lg overflow-hidden text-sm font-sans">
      <div className="flex gap-3 p-3.5">
        <div className="w-1 rounded-full shrink-0 self-stretch" style={{ backgroundColor: color || "#7c3aed" }} />
        <div className="min-w-0 flex-1">
          {thumbnailUrl && (
            <img src={thumbnailUrl} alt="thumbnail"
              className="float-right w-12 h-12 rounded-lg object-cover ml-3 mb-1"
              onError={e => (e.currentTarget.style.display = "none")} />
          )}
          <p className="font-semibold text-white truncate">{title || "Panel Title"}</p>
          <p className="text-xs text-zinc-400 mt-1 leading-relaxed whitespace-pre-line line-clamp-3">
            {description || "Panel description."}
          </p>
          {imageUrl && (
            <img src={imageUrl} alt="embed"
              className="mt-2 rounded-lg w-full max-h-24 object-cover"
              onError={e => (e.currentTarget.style.display = "none")} />
          )}
          {footerText && (
            <p className="mt-2 text-[10px] text-zinc-500 border-t border-zinc-600/40 pt-1">{footerText}</p>
          )}
        </div>
      </div>
      {buttons.filter(b => b.label.trim()).length > 0 && (
        <div className="px-3.5 pb-3 flex flex-wrap gap-1.5">
          {buttons.filter(b => b.label.trim()).map(btn => (
            <span key={btn.id}
              className="px-3 py-1 rounded text-[11px] font-semibold text-white"
              style={{ backgroundColor: styleColor[btn.style] }}>
              {btn.emoji ? `${btn.emoji} ` : ""}{btn.label}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── Button editor card ─────────────────────────────────────────────────────  */
function ButtonEditor({
  btn, index, total, categories, roles,
  onChange, onRemove,
}: {
  btn: PanelButton; index: number; total: number;
  categories: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string; color: number }>;
  onChange: (updated: PanelButton) => void;
  onRemove: () => void;
}) {
  const inputCls = "w-full h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition";

  return (
    <div className="rounded-xl border border-white/10 bg-white/[0.025] overflow-hidden">
      {/* Card header */}
      <div className="flex items-center gap-2 px-4 py-2.5 border-b border-white/8 bg-white/[0.02]">
        <GripVertical className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0" />
        <span className="text-xs font-semibold text-muted-foreground">Button {index + 1}</span>
        <div className="ml-auto flex items-center gap-2">
          {/* Style picker */}
          <div className="flex gap-1">
            {BUTTON_STYLES.map(s => (
              <button key={s.key} type="button" title={s.label}
                onClick={() => onChange({ ...btn, style: s.key })}
                className={`w-5 h-5 rounded-full transition-all ${s.bgClass} ${btn.style === s.key ? "ring-2 ring-white ring-offset-1 ring-offset-card scale-110" : "opacity-60 hover:opacity-90"}`} />
            ))}
          </div>
          {total > 1 && (
            <button type="button" onClick={onRemove}
              className="w-6 h-6 rounded-md flex items-center justify-center text-red-400/60 hover:text-red-400 hover:bg-red-500/10 transition-colors">
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Fields */}
      <div className="p-4 space-y-3">
        <div className="flex gap-2">
          <div className="w-20 shrink-0">
            <label className="block text-[10px] font-semibold text-muted-foreground/70 mb-1">Emoji</label>
            <input value={btn.emoji} onChange={e => onChange({ ...btn, emoji: e.target.value })}
              placeholder="🎟️" maxLength={2}
              className="w-full h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white text-center focus:outline-none focus:ring-2 focus:ring-primary/40 transition" />
          </div>
          <div className="flex-1">
            <label className="block text-[10px] font-semibold text-muted-foreground/70 mb-1">Button Label <span className="text-red-400">*</span></label>
            <input required value={btn.label} onChange={e => onChange({ ...btn, label: e.target.value })}
              placeholder="e.g. Support Ticket" className={inputCls} />
          </div>
        </div>

        <div>
          <label className="block text-[10px] font-semibold text-muted-foreground/70 mb-1">Welcome Message</label>
          <textarea rows={2} value={btn.welcomeMessage}
            onChange={e => onChange({ ...btn, welcomeMessage: e.target.value })}
            placeholder="Welcome! Please describe your issue in detail. Staff will assist you shortly."
            className="w-full px-3 py-2 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition resize-none" />
        </div>

        <div>
          <label className="flex items-center gap-1 text-[10px] font-semibold text-muted-foreground/70 mb-1">
            <ImageIcon className="w-3 h-3" /> Welcome Image URL
            <span className="font-normal text-muted-foreground/50 ml-1">(shown when ticket opens)</span>
          </label>
          <input value={btn.welcomeImageUrl} onChange={e => onChange({ ...btn, welcomeImageUrl: e.target.value })}
            placeholder="https://example.com/image.png" className={inputCls} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="block text-[10px] font-semibold text-muted-foreground/70 mb-1">
              Open Category <span className="font-normal text-muted-foreground/50">(ticket created in)</span>
            </label>
            <select
              value={btn.ticketCategoryId || "none"}
              onChange={e => onChange({ ...btn, ticketCategoryId: e.target.value === "none" ? "" : e.target.value })}
              className={inputCls + " cursor-pointer"}>
              <option value="none">None</option>
              {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-semibold text-muted-foreground/70 mb-1">
              Close Category <span className="font-normal text-muted-foreground/50">(moved to on close)</span>
            </label>
            <select
              value={btn.closedCategoryId || "none"}
              onChange={e => onChange({ ...btn, closedCategoryId: e.target.value === "none" ? "" : e.target.value })}
              className={inputCls + " cursor-pointer"}>
              <option value="none">None</option>
              {categories.map(cat => <option key={cat.id} value={cat.id}>{cat.name}</option>)}
            </select>
          </div>
        </div>

        <div>
          <label className="flex items-center gap-1.5 text-[10px] font-semibold text-muted-foreground/70 mb-1.5">
            <ShieldCheck className="w-3 h-3" /> Staff Roles
            <span className="font-normal text-muted-foreground/50">(can see &amp; manage these tickets)</span>
          </label>
          <RoleMultiSelect
            roles={roles}
            value={btn.staffRoleIds}
            onChange={v => onChange({ ...btn, staffRoleIds: v })}
          />
        </div>

        {/* Mini preview of how the welcome embed will look */}
        {(btn.welcomeMessage || btn.welcomeImageUrl) && (
          <div className="bg-[#2b2d31] rounded-lg p-2.5 text-xs">
            <p className="text-zinc-300 font-semibold mb-0.5">{btn.emoji ? `${btn.emoji} ` : ""}{btn.label || "Ticket"} — #0001</p>
            <p className="text-zinc-400 line-clamp-2 leading-relaxed">{btn.welcomeMessage || "—"}</p>
            {btn.welcomeImageUrl && (
              <img src={btn.welcomeImageUrl} alt="preview"
                className="mt-1.5 rounded max-h-12 w-full object-cover"
                onError={e => (e.currentTarget.style.display = "none")} />
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Panel form modal ───────────────────────────────────────────────────────  */
function PanelFormModal({
  title, form, setForm, onCancel, onSubmit, isPending, submitLabel, categories, roles,
}: {
  title: string;
  form: ReturnType<typeof defaultForm>;
  setForm: React.Dispatch<React.SetStateAction<ReturnType<typeof defaultForm>>>;
  onCancel: () => void;
  onSubmit: (e: React.FormEvent) => void;
  isPending: boolean;
  submitLabel: string;
  categories: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string; color: number }>;
}) {
  const inputCls = "w-full h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition";

  const updateButton = (id: string, updated: PanelButton) =>
    setForm(f => ({ ...f, buttons: f.buttons.map(b => b.id === id ? updated : b) }));

  const removeButton = (id: string) =>
    setForm(f => ({ ...f, buttons: f.buttons.filter(b => b.id !== id) }));

  const addButton = () =>
    setForm(f => ({ ...f, buttons: [...f.buttons, newButton()] }));

  const hasEmptyLabel = form.buttons.some(b => !b.label.trim());

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={onCancel} />
      <div className="relative z-10 w-full max-w-xl bg-card border border-white/10 rounded-xl shadow-2xl max-h-[94vh] flex flex-col">

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/8 shrink-0">
          <div>
            <h2 className="font-semibold text-white text-sm">{title}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">Customize the embed and configure each ticket button.</p>
          </div>
          <button onClick={onCancel}
            className="w-7 h-7 rounded-lg bg-white/5 flex items-center justify-center hover:bg-white/10 transition-colors text-muted-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="flex-1 overflow-y-auto p-5 space-y-6 min-h-0">

          {/* Internal Name */}
          <div>
            <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Internal Name <span className="text-red-400">*</span></label>
            <input required value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
              placeholder="e.g. main-support-panel" className={inputCls} />
          </div>

          {/* ── Embed ── */}
          <div>
            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 mb-3">Embed Content</p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Embed Title</label>
                <input value={form.embedTitle} onChange={e => setForm(f => ({ ...f, embedTitle: e.target.value }))}
                  placeholder="🎫 Support System" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Description</label>
                <textarea rows={2} value={form.embedDescription}
                  onChange={e => setForm(f => ({ ...f, embedDescription: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition resize-none" />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Accent Color</label>
                <div className="flex gap-2">
                  <input type="color" value={form.embedColor}
                    onChange={e => setForm(f => ({ ...f, embedColor: e.target.value }))}
                    className="w-10 h-9 p-1 rounded-lg bg-background border border-white/8 cursor-pointer" />
                  <input value={form.embedColor}
                    onChange={e => setForm(f => ({ ...f, embedColor: e.target.value }))}
                    className="flex-1 h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white font-mono focus:outline-none focus:ring-2 focus:ring-primary/40 transition" />
                </div>
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1.5">
                  <ImageIcon className="w-3.5 h-3.5" /> Banner Image URL
                </label>
                <input value={form.embedImageUrl}
                  onChange={e => setForm(f => ({ ...f, embedImageUrl: e.target.value }))}
                  placeholder="https://example.com/banner.png" className={inputCls} />
              </div>
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground mb-1.5">
                  <ImageIcon className="w-3.5 h-3.5" /> Thumbnail URL
                  <span className="font-normal text-muted-foreground/50">(top-right icon)</span>
                </label>
                <input value={form.embedThumbnailUrl}
                  onChange={e => setForm(f => ({ ...f, embedThumbnailUrl: e.target.value }))}
                  placeholder="https://example.com/icon.png" className={inputCls} />
              </div>
              <div>
                <label className="block text-xs font-semibold text-muted-foreground mb-1.5">Footer Text</label>
                <input value={form.footerText}
                  onChange={e => setForm(f => ({ ...f, footerText: e.target.value }))}
                  placeholder="FrostPanel • Support System" className={inputCls} />
              </div>
            </div>
          </div>

          {/* ── Buttons ── */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60">Ticket Buttons</p>
                <p className="text-xs text-muted-foreground mt-0.5">Each button opens its own ticket with a custom message and image.</p>
              </div>
              <span className="text-xs text-muted-foreground">{form.buttons.length}/5</span>
            </div>
            <div className="space-y-3">
              {form.buttons.map((btn, idx) => (
                <ButtonEditor
                  key={btn.id}
                  btn={btn}
                  index={idx}
                  total={form.buttons.length}
                  categories={categories}
                  roles={roles}
                  onChange={updated => updateButton(btn.id, updated)}
                  onRemove={() => removeButton(btn.id)}
                />
              ))}
            </div>
            {form.buttons.length < 5 && (
              <button type="button" onClick={addButton}
                className="mt-3 w-full py-2.5 rounded-xl border border-dashed border-white/15 text-sm text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5 transition-all flex items-center justify-center gap-2">
                <Plus className="w-3.5 h-3.5" /> Add Button
              </button>
            )}
            {hasEmptyLabel && (
              <p className="text-xs text-amber-400/80 mt-2">Every button needs a label.</p>
            )}
          </div>

          {/* ── Settings ── */}
          <div>
            <p className="text-[10px] uppercase tracking-widest font-semibold text-muted-foreground/60 mb-3">Settings</p>
            <label className="flex items-center justify-between gap-4 px-3 py-3 rounded-lg border border-white/8 bg-white/[0.02] cursor-pointer hover:border-white/15 transition-colors">
              <div>
                <p className="text-sm text-white font-medium">Allow users to delete tickets</p>
                <p className="text-xs text-muted-foreground mt-0.5">Ticket openers can permanently delete their own ticket.</p>
              </div>
              <div
                className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${form.allowUserDelete ? "bg-primary" : "bg-white/10"}`}
                onClick={() => setForm(f => ({ ...f, allowUserDelete: !f.allowUserDelete }))}>
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${form.allowUserDelete ? "translate-x-4" : "translate-x-0.5"}`} />
              </div>
            </label>
            <label className="flex items-center justify-between gap-4 px-3 py-3 rounded-lg border border-white/8 bg-white/[0.02] cursor-pointer hover:border-white/15 transition-colors">
              <div>
                <p className="text-sm text-white font-medium">Enable ticket claiming</p>
                <p className="text-xs text-muted-foreground mt-0.5">Shows a Claim button so staff can assign themselves to a ticket.</p>
              </div>
              <div
                className={`relative w-9 h-5 rounded-full transition-colors shrink-0 ${form.claimEnabled ? "bg-primary" : "bg-white/10"}`}
                onClick={() => setForm(f => ({ ...f, claimEnabled: !f.claimEnabled }))}>
                <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white shadow transition-transform ${form.claimEnabled ? "translate-x-4" : "translate-x-0.5"}`} />
              </div>
            </label>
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
              buttons={form.buttons}
            />
          </div>

        </form>

        {/* Footer */}
        <div className="flex gap-3 px-5 py-4 border-t border-white/8 shrink-0">
          <button type="button" onClick={onCancel}
            className="flex-1 py-2.5 rounded-lg border border-white/10 text-white text-sm hover:bg-white/5 transition-colors">
            Cancel
          </button>
          <button type="button" disabled={isPending || hasEmptyLabel || form.buttons.length === 0}
            onClick={onSubmit as any}
            className="flex-1 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors disabled:opacity-60">
            {isPending ? "Saving…" : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════════
   Ticket Settings Tab
══════════════════════════════════════════════════════════════════════════════ */
const settingInputCls = "h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary/40 transition";

/* ── Button Styles constants ──────────────────────────────────────────────── */
const TS_BTN_KEYS = ["close", "confirm", "cancel", "reopen", "delete", "claim", "unclaim"] as const;
type TSBtnKey = typeof TS_BTN_KEYS[number];
const TS_BTN_META: Record<TSBtnKey, { heading: string; desc: string; defaultEmoji: string; defaultLabel: string; defaultMessage: string; defaultColor: string }> = {
  close:   { heading: "Close",         desc: "Close button on the welcome embed",                 defaultEmoji: "🔒", defaultLabel: "Close",         defaultMessage: "Are you sure you want to close this ticket? A transcript will be saved.", defaultColor: "#ed4245" },
  confirm: { heading: "Confirm Close",  desc: "Confirm button on the close confirmation prompt",   defaultEmoji: "✅", defaultLabel: "Confirm Close", defaultMessage: "",                                                                        defaultColor: "#ed4245" },
  cancel:  { heading: "Cancel Close",   desc: "Cancel button on the close confirmation prompt",    defaultEmoji: "❌", defaultLabel: "Cancel",        defaultMessage: "",                                                                        defaultColor: "#99aab5" },
  reopen:  { heading: "Reopen",         desc: "Reopen button shown after a ticket is closed",      defaultEmoji: "🔓", defaultLabel: "Reopen",        defaultMessage: "The ticket has been reopened. Staff will continue to assist you.",       defaultColor: "#57f287" },
  delete:  { heading: "Delete",         desc: "Permanently delete the ticket channel",             defaultEmoji: "🗑️", defaultLabel: "Delete",       defaultMessage: "Deleting ticket in 5 seconds…",                                          defaultColor: "#ed4245" },
  claim:   { heading: "Claim",          desc: "Claim button (panel claim toggle must be enabled)", defaultEmoji: "👤", defaultLabel: "Claim",         defaultMessage: "is now handling this ticket.",                                            defaultColor: "#fee75c" },
  unclaim: { heading: "Unclaim",        desc: "Unclaim button shown after a ticket is claimed",    defaultEmoji: "↩",  defaultLabel: "Unclaim",       defaultMessage: "has released the claim on this ticket.",                                  defaultColor: "#99aab5" },
};
type TSStyleKey = "primary" | "success" | "danger" | "secondary";
const TS_STYLE_OPTIONS: { value: TSStyleKey; label: string; cls: string; dot: string }[] = [
  { value: "primary",   label: "Blue (Primary)",  cls: "text-[#5865f2]", dot: "bg-[#5865f2]" },
  { value: "success",   label: "Green (Success)", cls: "text-[#57f287]", dot: "bg-[#57f287]" },
  { value: "danger",    label: "Red (Danger)",    cls: "text-[#ed4245]", dot: "bg-[#ed4245]" },
  { value: "secondary", label: "Grey (Secondary)",cls: "text-white/50",  dot: "bg-white/30"  },
];

/* ── Custom colour-aware style selector ─────────────────────────────────── */
function StyleSelect({ value, onChange }: { value: TSStyleKey; onChange: (v: TSStyleKey) => void }) {
  const [open, setOpen] = useState(false);
  const ref             = useRef<HTMLDivElement>(null);
  const opt             = TS_STYLE_OPTIONS.find(o => o.value === value) ?? TS_STYLE_OPTIONS[3]!;

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  return (
    <div ref={ref} className="relative flex-1">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        className="w-full h-9 px-2.5 flex items-center gap-2 rounded-lg bg-[#12121a] border border-white/10 text-xs font-medium text-white hover:border-white/20 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
      >
        <span className={`w-2 h-2 rounded-full shrink-0 ${opt.dot}`} />
        <span className={`flex-1 text-left ${opt.cls}`}>{opt.label}</span>
        <ChevronDown className="w-3 h-3 text-white/40 shrink-0" />
      </button>
      {open && (
        <div className="absolute z-50 top-full mt-1 left-0 right-0 rounded-lg bg-[#12121a] border border-white/10 shadow-xl overflow-hidden">
          {TS_STYLE_OPTIONS.map(o => (
            <button
              key={o.value}
              type="button"
              onClick={() => { onChange(o.value); setOpen(false); }}
              className={`w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium hover:bg-white/5 transition ${o.value === value ? "bg-white/[0.07]" : ""}`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${o.dot}`} />
              <span className={o.cls}>{o.label}</span>
              {o.value === value && <Check className="w-3 h-3 ml-auto text-primary shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
type TSButtonStylesForm = Record<TSBtnKey, { emoji: string; style: TSStyleKey; label: string; message: string; embedColor: string }>;

function defaultTSButtonStyles(): TSButtonStylesForm {
  return Object.fromEntries(TS_BTN_KEYS.map(k => [k, {
    emoji:      TS_BTN_META[k].defaultEmoji,
    style:      "secondary" as TSStyleKey,
    label:      TS_BTN_META[k].defaultLabel,
    message:    TS_BTN_META[k].defaultMessage,
    embedColor: TS_BTN_META[k].defaultColor,
  }])) as TSButtonStylesForm;
}

function SettingRow({ label, description, children }: { label: string; description?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div className="flex-1 min-w-0">
        <p className="text-sm text-white font-medium">{label}</p>
        {description && <p className="text-xs text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function SettingCard({ icon: Icon, title, description, children }: { icon: any; title: string; description: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-white/8 bg-card overflow-hidden">
      <div className="flex items-start gap-3 px-5 py-4 border-b border-white/[0.05]">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0 mt-0.5">
          <Icon className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h2 className="font-semibold text-white text-sm">{title}</h2>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
      </div>
      <div className="p-5 space-y-5">{children}</div>
    </div>
  );
}

function ChannelSelect({ channels, value, onChange }: { channels: any[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <select
      value={value ?? "none"}
      onChange={e => onChange(e.target.value === "none" ? null : e.target.value)}
      className={`${settingInputCls} max-w-[200px] w-full`}
    >
      <option value="none">None</option>
      {channels.map((c: any) => <option key={c.id} value={c.id}>#{c.name}</option>)}
    </select>
  );
}

function TicketSettingsTab({ guildId }: { guildId: string }) {
  const queryClient    = useQueryClient();
  const { toast }      = useToast();

  const { data: settings, isLoading } = useGetGuildSettings(guildId, { query: { enabled: true } });
  const { data: channels }            = useGetGuildChannels(guildId,  { query: { enabled: true } });
  const updateSettings = useUpdateGuildSettings();

  const [form, setForm] = useState({
    logChannelId:        null as string | null,
    transcriptChannelId: null as string | null,
    closedCategoryId:    null as string | null,
    maxOpenTickets:      1,
    allowUserClose:      true,
    ticketNameFormat:    "ticket-{number}",
    welcomeMessage:      "",
    buttonStyles:        defaultTSButtonStyles(),
    embedColor:          "#5865f2",
  });

  useEffect(() => {
    if (settings) {
      const saved = (settings as any).buttonStyles as Partial<TSButtonStylesForm> | null;
      const merged = defaultTSButtonStyles();
      if (saved) TS_BTN_KEYS.forEach(k => {
        if (saved[k]) merged[k] = {
          emoji:      saved[k]!.emoji      || merged[k].emoji,
          style:      (saved[k]!.style as TSStyleKey) || merged[k].style,
          label:      saved[k]!.label      || merged[k].label,
          message:    saved[k]!.message    !== undefined ? saved[k]!.message    : merged[k].message,
          embedColor: saved[k]!.embedColor || merged[k].embedColor,
        };
      });
      setForm({
        logChannelId:        (settings as any).logChannelId        ?? null,
        transcriptChannelId: (settings as any).transcriptChannelId ?? null,
        closedCategoryId:    (settings as any).closedCategoryId    ?? null,
        maxOpenTickets:      settings.maxOpenTickets,
        allowUserClose:      settings.allowUserClose,
        ticketNameFormat:    settings.ticketNameFormat,
        welcomeMessage:      settings.welcomeMessage ?? "",
        buttonStyles:        merged,
        embedColor:          (settings as any).embedColor ?? "#5865f2",
      });
    }
  }, [settings]);

  const save = () => {
    updateSettings.mutate({ guildId, data: form as any }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildSettingsQueryKey(guildId) });
        toast({ title: "Settings saved", description: "Ticket settings updated." });
      },
      onError: () => toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" }),
    });
  };

  const textChannels      = (channels as any)?.text       ?? [];
  const categoryChannels  = (channels as any)?.categories ?? [];

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        {[1,2,3].map(i => <div key={i} className="h-40 bg-white/5 rounded-xl" />)}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* General */}
        <SettingCard icon={Settings2} title="General" description="Basic ticket behaviour and display preferences.">
          <SettingRow label="Ticket Name Format" description="Use {number} for the ticket ID.">
            <input value={form.ticketNameFormat}
              onChange={e => setForm(f => ({ ...f, ticketNameFormat: e.target.value }))}
              className={`${settingInputCls} w-44`} />
          </SettingRow>
          <SettingRow label="Max Open Tickets per User">
            <input type="number" min={1} max={20} value={form.maxOpenTickets}
              onChange={e => setForm(f => ({ ...f, maxOpenTickets: parseInt(e.target.value) || 1 }))}
              className={`${settingInputCls} w-24`} />
          </SettingRow>
          <SettingRow label="Allow Members to Close" description="Users can close their own tickets.">
            <Switch checked={form.allowUserClose} onCheckedChange={v => setForm(f => ({ ...f, allowUserClose: v }))} />
          </SettingRow>
          <SettingRow label="Default Welcome Message">
            <textarea rows={2} value={form.welcomeMessage}
              onChange={e => setForm(f => ({ ...f, welcomeMessage: e.target.value }))}
              placeholder="Welcome! Support will be with you shortly."
              className="px-3 py-2 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition w-52 resize-none" />
          </SettingRow>
          <SettingRow label="Embed Colour" description="Left-bar colour used on all ticket embeds.">
            <div className="flex items-center gap-2">
              <label
                className="relative w-9 h-9 rounded-lg overflow-hidden border border-white/10 cursor-pointer hover:border-white/25 transition shrink-0"
                style={{ backgroundColor: form.embedColor }}
              >
                <input
                  type="color"
                  value={form.embedColor}
                  onChange={e => setForm(f => ({ ...f, embedColor: e.target.value }))}
                  className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                />
              </label>
              <input
                type="text"
                value={form.embedColor}
                onChange={e => {
                  const v = e.target.value;
                  if (/^#[0-9a-fA-F]{0,6}$/.test(v)) setForm(f => ({ ...f, embedColor: v }));
                }}
                maxLength={7}
                className={`${settingInputCls} w-28 font-mono uppercase`}
                placeholder="#5865F2"
              />
            </div>
          </SettingRow>
        </SettingCard>

        {/* Logs */}
        <SettingCard icon={ScrollText} title="Logs & Transcripts" description="Where the bot posts logs and ticket transcripts.">
          <SettingRow label="Action Log Channel" description="Ticket opens, closes, and claims are logged here.">
            <ChannelSelect channels={textChannels} value={form.logChannelId} onChange={v => setForm(f => ({ ...f, logChannelId: v }))} />
          </SettingRow>
          <SettingRow label="Transcript Channel" description="HTML transcripts are posted here when a ticket is closed.">
            <ChannelSelect channels={textChannels} value={form.transcriptChannelId} onChange={v => setForm(f => ({ ...f, transcriptChannelId: v }))} />
          </SettingRow>
        </SettingCard>

        {/* Permissions info */}
        <SettingCard icon={Hash} title="Roles & Permissions" description="Staff access and permissions for tickets.">
          <div className="rounded-lg border border-white/8 bg-background p-4 text-sm">
            <p className="text-xs text-muted-foreground leading-relaxed">
              Members of <strong className="text-white">staff roles</strong> and <strong className="text-white">admin roles</strong> can claim, close, reopen, and delete any ticket.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              <span className="text-primary font-medium">Note:</span> Users with the <strong className="text-white">Administrator</strong> Discord permission always have full access.
            </p>
          </div>
        </SettingCard>

      </div>

      {/* ── Button Styles ──────────────────────────────────────────────────── */}
      <SettingCard icon={Sliders} title="Button Styles" description="Customise the appearance and messages for every bot action button.">
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
          {TS_BTN_KEYS.map(key => {
            const meta     = TS_BTN_META[key];
            const val      = form.buttonStyles[key];
            const styleOpt = TS_STYLE_OPTIONS.find(s => s.value === val.style) ?? TS_STYLE_OPTIONS[3]!;
            const update   = (field: string, value: string) =>
              setForm(f => ({ ...f, buttonStyles: { ...f.buttonStyles, [key]: { ...f.buttonStyles[key], [field]: value } } }));
            return (
              <div key={key} className="rounded-xl border border-white/8 bg-white/[0.025] p-4 space-y-3 flex flex-col">
                {/* Heading */}
                <div>
                  <p className="text-sm font-semibold text-white">{meta.heading}</p>
                  <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">{meta.desc}</p>
                </div>

                {/* Appearance: emoji + color */}
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground/70">Appearance</p>
                  <div className="flex items-center gap-2">
                    <input
                      value={val.emoji}
                      onChange={e => update("emoji", e.target.value)}
                      placeholder={meta.defaultEmoji}
                      title="Emoji (optional)"
                      className="w-12 h-9 px-1 text-center rounded-lg bg-background border border-white/8 text-base text-white focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
                    />
                    <StyleSelect
                      value={val.style}
                      onChange={v => update("style", v)}
                    />
                  </div>
                </div>

                {/* Button Name */}
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground/70">Button Name</p>
                  <input
                    value={val.label}
                    onChange={e => update("label", e.target.value)}
                    placeholder={meta.defaultLabel}
                    className="w-full h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
                  />
                </div>

                {/* Embed Message — skip for confirm/cancel/delete */}
                {key !== "confirm" && key !== "cancel" && key !== "delete" && (
                  <div className="space-y-1.5 flex-1 flex flex-col">
                    <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground/70">Embed Message</p>
                    <textarea
                      value={val.message}
                      onChange={e => update("message", e.target.value)}
                      placeholder={meta.defaultMessage || "Leave blank for default"}
                      rows={2}
                      className="flex-1 w-full px-3 py-2 rounded-lg bg-background border border-white/8 text-xs text-white placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40 transition resize-none"
                    />
                  </div>
                )}

                {/* Embed Colour */}
                <div className="space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider font-medium text-muted-foreground/70">Embed Colour</p>
                  <div className="flex items-center gap-2">
                    <label
                      className="relative w-8 h-8 rounded-lg overflow-hidden border border-white/10 cursor-pointer hover:border-white/25 transition shrink-0"
                      style={{ backgroundColor: val.embedColor }}
                    >
                      <input
                        type="color"
                        value={val.embedColor}
                        onChange={e => update("embedColor", e.target.value)}
                        className="absolute inset-0 opacity-0 cursor-pointer w-full h-full"
                      />
                    </label>
                    <input
                      type="text"
                      value={val.embedColor}
                      onChange={e => {
                        const v = e.target.value;
                        if (/^#[0-9a-fA-F]{0,6}$/.test(v)) update("embedColor", v);
                      }}
                      maxLength={7}
                      className="flex-1 h-8 px-2 rounded-lg bg-background border border-white/8 text-xs text-white font-mono uppercase focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
                      placeholder={meta.defaultColor}
                    />
                  </div>
                </div>

                {/* Preview chip */}
                <div className="inline-flex items-center gap-1.5 self-start">
                  <span className="w-1 h-5 rounded-full shrink-0" style={{ backgroundColor: val.embedColor }} />
                  <div className={`text-[11px] px-2.5 py-1 rounded-lg bg-white/[0.04] border border-white/[0.06] inline-flex items-center gap-1.5 font-medium ${styleOpt.cls}`}>
                    <span className="text-white/80">{val.emoji || meta.defaultEmoji}</span>
                    <span>{val.label || meta.defaultLabel}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </SettingCard>

      <div className="flex justify-end">
        <button onClick={save} disabled={updateSettings.isPending}
          className="px-6 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors disabled:opacity-60 shadow shadow-primary/20">
          {updateSettings.isPending ? "Saving…" : "Save Settings"}
        </button>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════════
   Main Page
══════════════════════════════════════════════════════════════════════════════ */
export function ServerPanels() {
  const { guildId }   = useParams();
  const queryClient   = useQueryClient();
  const { toast }     = useToast();

  const [activeTab, setActiveTab]           = useState<"panels" | "settings">("panels");
  const [showCreate, setShowCreate]         = useState(false);
  const [editPanel, setEditPanel]           = useState<any | null>(null);
  const [sendModalPanel, setSendModalPanel] = useState<any | null>(null);
  const [sendChannelId, setSendChannelId]   = useState("");
  const [isSending, setIsSending]           = useState(false);
  const [isSavingEdit, setIsSavingEdit]     = useState(false);

  const [createForm, setCreateForm] = useState(defaultForm);
  const [editForm,   setEditForm]   = useState(defaultForm);

  const { data: panels, isLoading } = useGetGuildPanels(guildId || "", { query: { enabled: !!guildId } });
  const { data: channels }          = useGetGuildChannels(guildId || "", { query: { enabled: !!guildId } });
  const { data: rolesData }         = useGetGuildRoles(guildId || "", { query: { enabled: !!guildId } });
  const createPanel = useCreatePanel();
  const deletePanel = useDeletePanel();

  if (!guildId) return null;

  const roles = (Array.isArray(rolesData) ? rolesData : []) as Array<{ id: string; name: string; color: number }>;

  /* ── helpers to convert between form buttons and DB buttonConfigs ── */
  const formBtnsToConfigs = (buttons: PanelButton[]) =>
    buttons.map(b => ({
      id:               b.id,
      label:            b.label,
      style:            b.style,
      emoji:            b.emoji            || undefined,
      welcomeMessage:   b.welcomeMessage   || undefined,
      welcomeImageUrl:  b.welcomeImageUrl  || undefined,
      ticketCategoryId: b.ticketCategoryId || undefined,
      closedCategoryId: b.closedCategoryId || undefined,
      staffRoleIds:     b.staffRoleIds.length > 0 ? b.staffRoleIds : undefined,
    }));

  const configsToFormBtns = (configs: any[]): PanelButton[] =>
    configs.map(c => ({
      id:               c.id ?? safeUUID(),
      label:            c.label ?? "",
      style:            c.style ?? "primary",
      emoji:            c.emoji ?? "",
      welcomeMessage:   c.welcomeMessage ?? "",
      welcomeImageUrl:  c.welcomeImageUrl ?? "",
      ticketCategoryId: c.ticketCategoryId ?? "",
      closedCategoryId: c.closedCategoryId ?? "",
      staffRoleIds:     c.staffRoleIds ?? [],
    }));

  /* ── Create ── */
  const onCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createPanel.mutate({
      guildId,
      data: {
        name:              createForm.name,
        embedTitle:        createForm.embedTitle,
        embedDescription:  createForm.embedDescription,
        embedColor:        createForm.embedColor,
        embedImageUrl:     createForm.embedImageUrl     || null,
        embedThumbnailUrl: createForm.embedThumbnailUrl || null,
        footerText:        createForm.footerText        || null,
        allowUserDelete:   createForm.allowUserDelete,
        claimEnabled:      createForm.claimEnabled,
        buttonConfigs:     formBtnsToConfigs(createForm.buttons) as any,
      } as any,
    }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
        setShowCreate(false);
        setCreateForm(defaultForm);
        toast({ title: "Panel created", description: "Ticket panel saved." });
      },
      onError: () => toast({ title: "Error", description: "Failed to create panel.", variant: "destructive" }),
    });
  };

  /* ── Open edit ── */
  const openEdit = (panel: any) => {
    const configs = Array.isArray(panel.buttonConfigs) && panel.buttonConfigs.length > 0
      ? configsToFormBtns(panel.buttonConfigs)
      : [newButton()];

    setEditForm({
      name:              panel.name              ?? "",
      embedTitle:        panel.embedTitle        ?? "",
      embedDescription:  panel.embedDescription  ?? "",
      embedColor:        panel.embedColor        ?? "#7c3aed",
      embedImageUrl:     panel.embedImageUrl     ?? "",
      embedThumbnailUrl: panel.embedThumbnailUrl ?? "",
      footerText:        panel.footerText        ?? "",
      allowUserDelete:   panel.allowUserDelete   ?? false,
      claimEnabled:      (panel as any).claimEnabled ?? false,
      buttons:           configs,
    });
    setEditPanel(panel);
  };

  /* ── Save edit ── */
  const onEditSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingEdit(true);
    try {
      const res = await fetch(`${BASE}/api/guilds/${guildId}/panels/${editPanel.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({
          name:              editForm.name,
          embedTitle:        editForm.embedTitle,
          embedDescription:  editForm.embedDescription,
          embedColor:        editForm.embedColor,
          embedImageUrl:     editForm.embedImageUrl     || null,
          embedThumbnailUrl: editForm.embedThumbnailUrl || null,
          footerText:        editForm.footerText        || null,
          allowUserDelete:   editForm.allowUserDelete,
          claimEnabled:      editForm.claimEnabled,
          buttonConfigs:     formBtnsToConfigs(editForm.buttons),
        }),
      });
      if (!res.ok) throw new Error();
      queryClient.invalidateQueries({ queryKey: getGetGuildPanelsQueryKey(guildId) });
      setEditPanel(null);
      toast({ title: "Panel updated", description: "Changes saved." });
    } catch {
      toast({ title: "Error", description: "Failed to update panel.", variant: "destructive" });
    } finally {
      setIsSavingEdit(false);
    }
  }, [guildId, editPanel, editForm, queryClient, toast]);

  /* ── Delete ── */
  const handleDelete = (panelId: number) => {
    if (!confirm("Delete this panel? This cannot be undone.")) return;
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
      if (!res.ok) throw new Error();
      toast({ title: "Panel sent!", description: "Embed posted to the channel." });
      setSendModalPanel(null);
    } catch {
      toast({ title: "Error", description: "Could not send panel. Check bot permissions.", variant: "destructive" });
    } finally {
      setIsSending(false);
    }
  };

  const textChannels     = (channels as any)?.text       ?? [];
  const discordCategories = (channels as any)?.categories ?? [];

  /* ── Panel card ── */
  const PanelCard = ({ panel }: { panel: any }) => {
    const configs: any[] = Array.isArray(panel.buttonConfigs) ? panel.buttonConfigs : [];
    const previewBtns: PanelButton[] = configs.map((c: any) => ({
      id: c.id ?? c.label, label: c.label ?? "", style: c.style ?? "primary",
      emoji: c.emoji ?? "", welcomeMessage: c.welcomeMessage ?? "", welcomeImageUrl: c.welcomeImageUrl ?? "",
      ticketCategoryId: c.ticketCategoryId ?? "", closedCategoryId: c.closedCategoryId ?? "",
    }));

    return (
      <div className="rounded-xl border border-white/8 bg-card p-5 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-white truncate">{panel.name}</h3>
            <p className="text-xs text-muted-foreground mt-0.5">{configs.length} button{configs.length !== 1 ? "s" : ""} · {panel.ticketCount ?? 0} ticket{panel.ticketCount !== 1 ? "s" : ""}</p>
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

        <EmbedPreview
          title={panel.embedTitle}
          description={panel.embedDescription}
          color={panel.embedColor}
          imageUrl={panel.embedImageUrl ?? undefined}
          thumbnailUrl={panel.embedThumbnailUrl ?? undefined}
          footerText={panel.footerText ?? undefined}
          buttons={previewBtns}
        />

        {(panel.embedImageUrl || panel.embedThumbnailUrl || panel.allowUserDelete) && (
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-white/[0.04]">
            {panel.embedImageUrl     && <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">Banner</span>}
            {panel.embedThumbnailUrl && <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">Thumbnail</span>}
            {panel.allowUserDelete   && <span className="text-[10px] px-2 py-0.5 rounded-full bg-red-500/10 text-red-400 border border-red-500/20">User Delete</span>}
          </div>
        )}
      </div>
    );
  };

  return (
    <ServerLayout guildId={guildId}>
      {/* Page header + tab switcher */}
      <div className="mb-6">
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h1 className="text-2xl font-bold text-white mb-1">Panels</h1>
            <p className="text-muted-foreground text-sm">Build custom ticket panels and configure ticket behaviour.</p>
          </div>
          {activeTab === "panels" && (
            <button onClick={() => { setCreateForm(defaultForm); setShowCreate(true); }}
              className="flex items-center gap-2 px-4 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors shadow shadow-primary/20 whitespace-nowrap">
              <Plus className="w-4 h-4" /> New Panel
            </button>
          )}
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/8 w-fit">
          {[
            { key: "panels",   label: "Ticket Panels" },
            { key: "settings", label: "Ticket Settings" },
          ].map(tab => (
            <button key={tab.key} onClick={() => setActiveTab(tab.key as any)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.key
                  ? "bg-primary text-white shadow shadow-primary/20"
                  : "text-muted-foreground hover:text-white"
              }`}>
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* ── Ticket Settings tab ── */}
      {activeTab === "settings" && <TicketSettingsTab guildId={guildId} />}

      {/* ── Panels tab ── */}
      {activeTab === "panels" && <>

      {/* How it works */}
      <div className="rounded-xl border border-white/8 bg-white/[0.02] px-4 py-3 mb-6 flex items-center gap-3">
        <LayoutTemplate className="w-4 h-4 text-primary shrink-0" />
        <p className="text-xs text-muted-foreground leading-relaxed">
          Design your embed, add up to 5 buttons, then post the panel to a Discord channel. Users click a button to instantly open a ticket of that type.
        </p>
      </div>

      {/* Panel grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {[1,2,3].map(i => <div key={i} className="h-52 rounded-xl bg-white/5 animate-pulse" />)}
        </div>
      ) : (panels?.length ?? 0) === 0 ? (
        <div className="rounded-xl border border-dashed border-white/12 py-16 text-center">
          <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center mx-auto mb-4">
            <LayoutTemplate className="w-6 h-6 text-muted-foreground" />
          </div>
          <h3 className="font-semibold text-white mb-1">No panels yet</h3>
          <p className="text-sm text-muted-foreground mb-5 max-w-xs mx-auto">Create your first ticket panel and send it to a Discord channel.</p>
          <button onClick={() => { setCreateForm(defaultForm); setShowCreate(true); }}
            className="px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors">
            Create First Panel
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {panels?.map((panel: any) => <PanelCard key={panel.id} panel={panel} />)}
        </div>
      )}

      {/* ── Create modal ── */}
      {showCreate && (
        <PanelFormModal
          title="Create Ticket Panel"
          form={createForm}
          setForm={setCreateForm}
          onCancel={() => setShowCreate(false)}
          onSubmit={onCreateSubmit}
          isPending={createPanel.isPending}
          submitLabel="Create Panel"
          categories={discordCategories}
          roles={roles}
        />
      )}

      {/* ── Edit modal ── */}
      {editPanel && (
        <PanelFormModal
          title={`Edit — ${editPanel.name}`}
          form={editForm}
          setForm={setEditForm}
          onCancel={() => setEditPanel(null)}
          onSubmit={onEditSubmit}
          isPending={isSavingEdit}
          submitLabel="Save Changes"
          categories={discordCategories}
          roles={roles}
        />
      )}

      {/* ── Send modal ── */}
      {sendModalPanel && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={() => setSendModalPanel(null)} />
          <div className="relative z-10 w-full max-w-sm bg-card border border-white/10 rounded-xl shadow-2xl p-5">
            <h2 className="font-semibold text-white mb-1">Send to Channel</h2>
            <p className="text-xs text-muted-foreground mb-4">
              Post <span className="text-white font-medium">"{sendModalPanel.name}"</span> embed to a Discord channel.
            </p>
            {textChannels.length === 0 ? (
              <p className="text-xs text-muted-foreground mb-4">No channels found. Make sure the bot is in this server.</p>
            ) : (
              <select value={sendChannelId} onChange={e => setSendChannelId(e.target.value)}
                className="w-full h-10 px-3 rounded-lg bg-background border border-white/8 text-sm text-white mb-4 focus:outline-none focus:ring-2 focus:ring-primary/40">
                <option value="">— Select a channel —</option>
                {textChannels.map((c: any) => (
                  <option key={c.id} value={c.id}>#{c.name}</option>
                ))}
              </select>
            )}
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
      </>}

    </ServerLayout>
  );
}
