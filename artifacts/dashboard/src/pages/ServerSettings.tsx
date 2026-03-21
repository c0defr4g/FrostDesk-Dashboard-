import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams } from "wouter";
import { useGetGuildSettings, useUpdateGuildSettings, getGetGuildSettingsQueryKey, useGetGuildChannels } from "@workspace/api-client-react";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Settings2, Hash, ScrollText, Shield, Sliders } from "lucide-react";

const BTN_KEYS = ["close", "confirm", "cancel", "reopen", "delete", "claim", "unclaim"] as const;
type BtnKey = typeof BTN_KEYS[number];
const BTN_META: Record<BtnKey, { heading: string; desc: string; defaultEmoji: string; defaultLabel: string; defaultMessage: string }> = {
  close:   { heading: "Close",         desc: "Close button on welcome embed",                   defaultEmoji: "🔒", defaultLabel: "Close",         defaultMessage: "Are you sure you want to close this ticket? A transcript will be saved." },
  confirm: { heading: "Confirm Close",  desc: "Confirm button on the close confirmation prompt",  defaultEmoji: "✅", defaultLabel: "Confirm Close", defaultMessage: "" },
  cancel:  { heading: "Cancel Close",   desc: "Cancel button on the close confirmation prompt",   defaultEmoji: "❌", defaultLabel: "Cancel",        defaultMessage: "" },
  reopen:  { heading: "Reopen",         desc: "Reopen button shown after a ticket is closed",     defaultEmoji: "🔓", defaultLabel: "Reopen",        defaultMessage: "The ticket has been reopened. Staff will continue to assist you." },
  delete:  { heading: "Delete",         desc: "Permanently delete the ticket channel",            defaultEmoji: "🗑️", defaultLabel: "Delete",       defaultMessage: "Deleting ticket in 5 seconds…" },
  claim:   { heading: "Claim",          desc: "Claim button (requires panel claim toggle on)",    defaultEmoji: "👤", defaultLabel: "Claim",         defaultMessage: "is now handling this ticket." },
  unclaim: { heading: "Unclaim",        desc: "Unclaim button shown after ticket is claimed",     defaultEmoji: "↩",  defaultLabel: "Unclaim",       defaultMessage: "has released the claim on this ticket." },
};
type StyleKey = "primary" | "success" | "danger" | "secondary";
const STYLE_OPTIONS: { value: StyleKey; label: string; cls: string }[] = [
  { value: "primary",   label: "Primary (Blurple)", cls: "text-[#5865f2]" },
  { value: "success",   label: "Success (Green)",   cls: "text-[#57f287]" },
  { value: "danger",    label: "Danger (Red)",       cls: "text-[#ed4245]" },
  { value: "secondary", label: "Secondary (Grey)",   cls: "text-white/50" },
];
type ButtonStylesForm = Record<BtnKey, { emoji: string; style: StyleKey; label: string; message: string }>;

function SectionCard({ icon: Icon, title, description, children }: {
  icon: any; title: string; description: string; children: React.ReactNode;
}) {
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

const inputCls = "h-9 px-3 rounded-lg bg-background border border-white/8 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary/40 transition";

function ChannelSelect({ channels, value, onChange }: { channels: any[]; value: string | null; onChange: (v: string | null) => void }) {
  return (
    <select
      value={value ?? "none"}
      onChange={e => onChange(e.target.value === "none" ? null : e.target.value)}
      className={`${inputCls} max-w-[220px] w-full`}
    >
      <option value="none">None</option>
      {channels.map((c: any) => (
        <option key={c.id} value={c.id}>#{c.name}</option>
      ))}
    </select>
  );
}

export function ServerSettings() {
  const { guildId } = useParams();
  const queryClient = useQueryClient();
  const { toast }   = useToast();

  const { data: settings, isLoading } = useGetGuildSettings(guildId || "", { query: { enabled: !!guildId } });
  const { data: channels }            = useGetGuildChannels(guildId || "", { query: { enabled: !!guildId } });
  const updateSettings = useUpdateGuildSettings();

  const defaultButtonStyles = (): ButtonStylesForm =>
    Object.fromEntries(BTN_KEYS.map(k => [k, {
      emoji:   BTN_META[k].defaultEmoji,
      style:   "secondary" as StyleKey,
      label:   BTN_META[k].defaultLabel,
      message: BTN_META[k].defaultMessage,
    }])) as ButtonStylesForm;

  const [form, setForm] = useState({
    logChannelId:        null as string | null,
    transcriptChannelId: null as string | null,
    maxOpenTickets:      1,
    allowUserClose:      true,
    ticketNameFormat:    "ticket-{number}",
    welcomeMessage:      "",
    staffRoleIds:        [] as string[],
    adminRoleIds:        [] as string[],
    buttonStyles:        defaultButtonStyles(),
  });

  useEffect(() => {
    if (settings) {
      const saved = (settings as any).buttonStyles as Partial<ButtonStylesForm> | null;
      const merged = defaultButtonStyles();
      if (saved) BTN_KEYS.forEach(k => {
        if (saved[k]) merged[k] = {
          emoji:   saved[k]!.emoji   || merged[k].emoji,
          style:   (saved[k]!.style as StyleKey) || merged[k].style,
          label:   saved[k]!.label   || merged[k].label,
          message: saved[k]!.message !== undefined ? saved[k]!.message : merged[k].message,
        };
      });
      setForm({
        logChannelId:        settings.logChannelId        ?? null,
        transcriptChannelId: settings.transcriptChannelId ?? null,
        maxOpenTickets:      settings.maxOpenTickets,
        allowUserClose:      settings.allowUserClose,
        ticketNameFormat:    settings.ticketNameFormat,
        welcomeMessage:      settings.welcomeMessage ?? "",
        staffRoleIds:        settings.staffRoleIds   ?? [],
        adminRoleIds:        settings.adminRoleIds   ?? [],
        buttonStyles:        merged,
      });
    }
  }, [settings]);

  if (!guildId) return null;

  const save = () => {
    updateSettings.mutate({ guildId, data: form as any }, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetGuildSettingsQueryKey(guildId) });
        toast({ title: "Settings saved", description: "Your server settings were updated." });
      },
      onError: () => toast({ title: "Error", description: "Failed to save settings.", variant: "destructive" }),
    });
  };

  const textChannels = (channels as any)?.text ?? [];

  if (isLoading) {
    return (
      <ServerLayout guildId={guildId}>
        <div className="space-y-4 animate-pulse">
          {[1, 2, 3].map(i => <div key={i} className="h-48 bg-white/5 rounded-xl" />)}
        </div>
      </ServerLayout>
    );
  }

  return (
    <ServerLayout guildId={guildId}>
      {/* Page header */}
      <div className="mb-7 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-white mb-1">Settings</h1>
          <p className="text-muted-foreground text-sm">Configure ticket behaviour, channels, and permissions.</p>
        </div>
        <button
          onClick={save}
          disabled={updateSettings.isPending}
          className="px-5 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors disabled:opacity-60 shadow shadow-primary/20"
        >
          {updateSettings.isPending ? "Saving…" : "Save Changes"}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* A — General */}
        <SectionCard icon={Settings2} title="General Configuration" description="Basic bot settings and display preferences.">
          <SettingRow label="Ticket Name Format" description="Use {number} for ticket ID.">
            <input
              value={form.ticketNameFormat}
              onChange={e => setForm(f => ({ ...f, ticketNameFormat: e.target.value }))}
              className={`${inputCls} w-44`}
            />
          </SettingRow>
          <SettingRow label="Max Open Tickets per User">
            <input
              type="number" min={1} max={20}
              value={form.maxOpenTickets}
              onChange={e => setForm(f => ({ ...f, maxOpenTickets: parseInt(e.target.value) || 1 }))}
              className={`${inputCls} w-24`}
            />
          </SettingRow>
          <SettingRow label="Allow Members to Close" description="Users can close their own tickets.">
            <Switch checked={form.allowUserClose} onCheckedChange={v => setForm(f => ({ ...f, allowUserClose: v }))} />
          </SettingRow>
          <SettingRow label="Welcome Message">
            <textarea
              value={form.welcomeMessage}
              onChange={e => setForm(f => ({ ...f, welcomeMessage: e.target.value }))}
              rows={2}
              placeholder="Welcome! Support will be with you shortly."
              className={`px-3 py-2 rounded-lg bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition w-52 resize-none`}
            />
          </SettingRow>
        </SectionCard>

        {/* B — Panel Setup */}
        <SectionCard icon={Hash} title="Panel Setup" description="Ticket categories used by the bot's /panel command.">
          <div className="rounded-lg border border-white/8 bg-background p-4">
            <p className="text-xs text-muted-foreground mb-3">
              The bot creates panels with the following categories automatically via{" "}
              <code className="text-primary">/panel</code>:
            </p>
            <div className="space-y-2">
              {["🎟️ Support Ticket", "💰 Buy Rank", "🤝 Partnership", "⚠️ Complaint"].map(cat => (
                <div key={cat} className="flex items-center gap-2 text-sm text-white/70">
                  <div className="w-1.5 h-1.5 rounded-full bg-primary/50 shrink-0" />
                  {cat}
                </div>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-3">
              Use the Panels page to send custom embeds to channels.
            </p>
          </div>
        </SectionCard>

        {/* C — Logs & Transcripts */}
        <SectionCard icon={ScrollText} title="Logs & Transcripts" description="Where the bot posts logs and HTML transcripts.">
          <SettingRow label="Action Log Channel" description="Ticket opens, closes, claims are logged here.">
            <ChannelSelect channels={textChannels} value={form.logChannelId} onChange={v => setForm(f => ({ ...f, logChannelId: v }))} />
          </SettingRow>
          <SettingRow label="Transcript Channel" description="HTML transcripts posted here on close.">
            <ChannelSelect channels={textChannels} value={form.transcriptChannelId} onChange={v => setForm(f => ({ ...f, transcriptChannelId: v }))} />
          </SettingRow>
        </SectionCard>

        {/* D — Permissions */}
        <SectionCard icon={Shield} title="Roles & Permissions" description="Roles with staff-level ticket access.">
          <div className="rounded-lg border border-white/8 bg-background p-4 text-sm">
            <p className="text-white/60 font-semibold text-[10px] uppercase tracking-wider mb-2">Staff Roles</p>
            <p className="text-xs text-muted-foreground leading-relaxed">
              Staff and admin roles are configured in the bot's database settings.
              Members of staff roles can claim, close, reopen, and delete any ticket.
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              <span className="text-primary font-medium">Note:</span>{" "}
              Users with the <strong className="text-white">Administrator</strong> Discord permission always have full access.
            </p>
          </div>
        </SectionCard>

        {/* E — Button Styles */}
        <div className="lg:col-span-2">
          <SectionCard icon={Sliders} title="Button Styles" description="Customize the appearance and messages of every bot action button.">
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {BTN_KEYS.map(key => {
                const meta = BTN_META[key];
                const val = form.buttonStyles[key];
                const styleOpt = STYLE_OPTIONS.find(s => s.value === val.style) ?? STYLE_OPTIONS[3]!;
                const updateField = (field: string, value: string) =>
                  setForm(f => ({ ...f, buttonStyles: { ...f.buttonStyles, [key]: { ...f.buttonStyles[key], [field]: value } } }));
                return (
                  <div key={key} className="rounded-lg border border-white/8 bg-white/[0.02] p-3 space-y-3">
                    {/* Header */}
                    <div>
                      <p className="text-sm text-white font-semibold">{meta.heading}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5 leading-relaxed">{meta.desc}</p>
                    </div>

                    {/* Emoji + Color row */}
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-1.5">Appearance</p>
                      <div className="flex items-center gap-2">
                        <input
                          value={val.emoji}
                          onChange={e => updateField("emoji", e.target.value)}
                          placeholder={meta.defaultEmoji}
                          title="Emoji (optional)"
                          className="w-12 h-8 px-1 text-center rounded-md bg-background border border-white/8 text-sm text-white focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
                        />
                        <select
                          value={val.style}
                          onChange={e => updateField("style", e.target.value)}
                          className={`flex-1 h-8 px-2 rounded-md bg-background border border-white/8 text-xs focus:outline-none focus:ring-2 focus:ring-primary/40 transition ${styleOpt.cls}`}
                        >
                          {STYLE_OPTIONS.map(o => (
                            <option key={o.value} value={o.value} className="text-white bg-[#0d0d14]">{o.label}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Label */}
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-1.5">Button Name</p>
                      <input
                        value={val.label}
                        onChange={e => updateField("label", e.target.value)}
                        placeholder={meta.defaultLabel}
                        className="w-full h-8 px-2.5 rounded-md bg-background border border-white/8 text-sm text-white placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40 transition"
                      />
                    </div>

                    {/* Message (not shown for confirm/cancel which have no embed message) */}
                    {key !== "confirm" && key !== "cancel" && key !== "delete" && (
                      <div>
                        <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-1.5">Embed Message</p>
                        <textarea
                          value={val.message}
                          onChange={e => updateField("message", e.target.value)}
                          placeholder={meta.defaultMessage || "Leave blank for default"}
                          rows={2}
                          className="w-full px-2.5 py-1.5 rounded-md bg-background border border-white/8 text-xs text-white placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40 transition resize-none"
                        />
                      </div>
                    )}

                    {/* Preview */}
                    <div className={`text-xs px-2.5 py-1 rounded-md bg-white/5 inline-flex items-center gap-1.5 ${styleOpt.cls}`}>
                      <span className="text-white/70">{val.emoji || meta.defaultEmoji}</span>
                      <span className="font-medium">{val.label || meta.defaultLabel}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        </div>
      </div>

      {/* Bottom save bar */}
      <div className="mt-6 flex justify-end">
        <button
          onClick={save}
          disabled={updateSettings.isPending}
          className="px-8 py-2.5 rounded-lg bg-primary text-white text-sm font-semibold hover:bg-primary/85 transition-colors disabled:opacity-60 shadow shadow-primary/20"
        >
          {updateSettings.isPending ? "Saving…" : "Save All Settings"}
        </button>
      </div>
    </ServerLayout>
  );
}
