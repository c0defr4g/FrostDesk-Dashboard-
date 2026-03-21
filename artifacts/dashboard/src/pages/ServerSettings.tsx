import { ServerLayout } from "@/components/layout/ServerLayout";
import { useParams } from "wouter";
import { useGetGuildSettings, useUpdateGuildSettings, getGetGuildSettingsQueryKey, useGetGuildChannels } from "@workspace/api-client-react";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Settings2, Hash, ScrollText, Shield } from "lucide-react";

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

  const [form, setForm] = useState({
    logChannelId:        null as string | null,
    transcriptChannelId: null as string | null,
    maxOpenTickets:      1,
    allowUserClose:      true,
    ticketNameFormat:    "ticket-{number}",
    welcomeMessage:      "",
    staffRoleIds:        [] as string[],
    adminRoleIds:        [] as string[],
  });

  useEffect(() => {
    if (settings) {
      setForm({
        logChannelId:        settings.logChannelId        ?? null,
        transcriptChannelId: settings.transcriptChannelId ?? null,
        maxOpenTickets:      settings.maxOpenTickets,
        allowUserClose:      settings.allowUserClose,
        ticketNameFormat:    settings.ticketNameFormat,
        welcomeMessage:      settings.welcomeMessage ?? "",
        staffRoleIds:        settings.staffRoleIds   ?? [],
        adminRoleIds:        settings.adminRoleIds   ?? [],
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
