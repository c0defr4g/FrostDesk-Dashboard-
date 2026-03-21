import {
  Client,
  GatewayIntentBits,
  Partials,
  REST,
  Routes,
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type Interaction,
  type ButtonInteraction,
  type ChatInputCommandInteraction,
  type TextChannel,
  type Guild,
} from "discord.js";
import { db } from "@workspace/db";
import {
  guildSettingsTable,
  ticketPanelsTable,
  ticketsTable,
  transcriptsTable,
} from "@workspace/db";
import { eq, and, count } from "drizzle-orm";
import { logger } from "./logger.js";
import { generateTranscriptHtml } from "./transcript.js";

// ─── Discord client ────────────────────────────────────────────────────────
// GuildMembers + MessageContent are privileged intents.
// Remove them here so the bot starts; they can be added once you enable them
// in the Discord Developer Portal → Bot → Privileged Gateway Intents.
export const discordClient = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
  ],
  partials: [Partials.Channel],
});

// ─── Category definitions ──────────────────────────────────────────────────
export const CATEGORIES = {
  support:     { label: "🎟️ Support Ticket",        name: "support"     },
  buyrank:     { label: "💰 Buy Rank",               name: "buy-rank"    },
  partnership: { label: "🤝 Partnership",             name: "partnership" },
  complaint:   { label: "⚠️ Complaint",              name: "complaint"   },
} as const;
type CategoryKey = keyof typeof CATEGORIES;

// ─── Slash commands ────────────────────────────────────────────────────────
const commands = [
  new SlashCommandBuilder()
    .setName("ticket")
    .setDescription("Ticket management commands")
    .addSubcommand((sub) =>
      sub
        .setName("close")
        .setDescription("Close the current ticket")
        .addStringOption((opt) =>
          opt.setName("reason").setDescription("Reason for closing").setRequired(false)
        )
    )
    .addSubcommand((sub) => sub.setName("reopen").setDescription("Re-open a closed ticket"))
    .addSubcommand((sub) => sub.setName("claim").setDescription("Claim this ticket"))
    .addSubcommand((sub) => sub.setName("unclaim").setDescription("Unclaim this ticket"))
    .addSubcommand((sub) => sub.setName("delete").setDescription("Delete this ticket channel"))
    .addSubcommand((sub) =>
      sub.setName("add").setDescription("Add a user to this ticket").addUserOption((opt) =>
        opt.setName("user").setDescription("User to add").setRequired(true)
      )
    )
    .addSubcommand((sub) =>
      sub.setName("remove").setDescription("Remove a user from this ticket").addUserOption((opt) =>
        opt.setName("user").setDescription("User to remove").setRequired(true)
      )
    )
    .addSubcommand((sub) =>
      sub.setName("rename").setDescription("Rename this ticket channel").addStringOption((opt) =>
        opt.setName("name").setDescription("New channel name").setRequired(true)
      )
    )
    .addSubcommand((sub) =>
      sub.setName("transcript").setDescription("Generate a transcript for this ticket")
    ),

];

// ─── Helpers ───────────────────────────────────────────────────────────────
async function getTicketByChannel(channelId: string) {
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.channelId, channelId))
    .limit(1);
  return ticket ?? null;
}

async function getGuildSettings(guildId: string) {
  const [settings] = await db
    .select()
    .from(guildSettingsTable)
    .where(eq(guildSettingsTable.guildId, guildId))
    .limit(1);
  return settings ?? null;
}

type MemberLike = {
  roles: { cache: Map<string, unknown> };
  permissions: { has: (perm: bigint) => boolean };
};

async function isStaff(member: MemberLike, guildId: string): Promise<boolean> {
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;
  const settings = await getGuildSettings(guildId);
  const staffRoles = [
    ...(settings?.staffRoleIds ?? []),
    ...(settings?.adminRoleIds ?? []),
  ];
  return staffRoles.some((roleId) => member.roles.cache.has(roleId));
}

async function sendLog(guild: Guild, embed: EmbedBuilder) {
  const settings = await getGuildSettings(guild.id);
  if (!settings?.logChannelId) return;
  try {
    const ch = guild.channels.cache.get(settings.logChannelId) as TextChannel | undefined;
    if (ch?.isTextBased()) await ch.send({ embeds: [embed] });
  } catch {
    // channel may be inaccessible
  }
}

/** Buttons shown inside every open ticket */
function ticketActionRow(ticketId: number) {
  return new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`tc_close_${ticketId}`)
      .setLabel("🔒 Close")
      .setStyle(ButtonStyle.Danger),
    new ButtonBuilder()
      .setCustomId(`tc_reopen_${ticketId}`)
      .setLabel("🔓 Reopen")
      .setStyle(ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId(`tc_claim_${ticketId}`)
      .setLabel("👤 Claim")
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`tc_unclaim_${ticketId}`)
      .setLabel("❌ Unclaim")
      .setStyle(ButtonStyle.Secondary),
  );
}

// ─── Ticket creation ───────────────────────────────────────────────────────
async function openCategoryTicket(
  guild: Guild,
  userId: string,
  username: string,
  categoryKey: CategoryKey,
) {
  const cat = CATEGORIES[categoryKey];
  const settings = await getGuildSettings(guild.id);
  const maxOpen = settings?.maxOpenTickets ?? 1;

  // Prevent duplicate open tickets (globally per user)
  const [openCount] = await db
    .select({ count: count() })
    .from(ticketsTable)
    .where(
      and(
        eq(ticketsTable.guildId, guild.id),
        eq(ticketsTable.userId, userId),
        eq(ticketsTable.status, "open")
      )
    );

  if ((openCount?.count ?? 0) >= maxOpen) {
    return {
      error: `You already have ${maxOpen} open ticket(s). Please close them before opening a new one.`,
    };
  }

  // Next ticket number
  const [maxTicket] = await db
    .select({ count: count() })
    .from(ticketsTable)
    .where(eq(ticketsTable.guildId, guild.id));

  const ticketNumber = (maxTicket?.count ?? 0) + 1;
  const channelName = `${cat.name}-${String(ticketNumber).padStart(4, "0")}`;

  const staffRoleIds = [...(settings?.staffRoleIds ?? []), ...(settings?.adminRoleIds ?? [])];

  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    topic: `Ticket #${ticketNumber} | ${cat.label} | ${username}`,
    permissionOverwrites: [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      {
        id: userId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      },
      ...staffRoleIds.map((roleId) => ({
        id: roleId,
        allow: [
          PermissionFlagsBits.ViewChannel,
          PermissionFlagsBits.SendMessages,
          PermissionFlagsBits.ReadMessageHistory,
        ],
      })),
    ],
  });

  const [ticket] = await db
    .insert(ticketsTable)
    .values({
      guildId: guild.id,
      channelId: channel.id,
      userId,
      username,
      panelId: null,
      panelName: cat.label,
      status: "open",
      ticketNumber,
    })
    .returning();

  // Welcome embed — green
  const welcomeEmbed = new EmbedBuilder()
    .setTitle(`${cat.label} — Ticket #${ticketNumber}`)
    .setDescription(
      settings?.welcomeMessage ??
        "Welcome! A staff member will be with you shortly.\nPlease describe your issue in detail."
    )
    .setColor(0x57f287)
    .addFields(
      { name: "Category", value: cat.label, inline: true },
      { name: "User", value: `<@${userId}>`, inline: true },
      { name: "Ticket #", value: `#${ticketNumber}`, inline: true }
    )
    .setTimestamp();

  const mentionParts = [
    `<@${userId}>`,
    ...staffRoleIds.map((r) => `<@&${r}>`),
  ].join(" ");

  await (channel as TextChannel).send({
    content: mentionParts,
    embeds: [welcomeEmbed],
    components: [ticketActionRow(ticket!.id)],
  });

  // Log
  await sendLog(
    guild,
    new EmbedBuilder()
      .setTitle("🎫 Ticket Opened")
      .setColor(0x57f287)
      .addFields(
        { name: "Ticket", value: `#${ticketNumber} — <#${channel.id}>`, inline: true },
        { name: "Category", value: cat.label, inline: true },
        { name: "User", value: `<@${userId}> (${username})`, inline: true }
      )
      .setTimestamp()
  );

  return { ticket: ticket!, channel };
}

// ─── Custom button ticket (from dashboard-built panels) ───────────────────
interface CustomBtnCfg {
  label: string;
  welcomeMessage?: string | null;
  welcomeImageUrl?: string | null;
  ticketCategoryId?: string | null;
  closedCategoryId?: string | null;
  staffRoleIds?: string[];
}

async function openCustomTicket(
  guild: Guild,
  userId: string,
  username: string,
  cfg: CustomBtnCfg,
  panelId: number,
) {
  const settings = await getGuildSettings(guild.id);
  const maxOpen  = settings?.maxOpenTickets ?? 1;

  const [openCount] = await db
    .select({ count: count() })
    .from(ticketsTable)
    .where(and(eq(ticketsTable.guildId, guild.id), eq(ticketsTable.userId, userId), eq(ticketsTable.status, "open")));

  if ((openCount?.count ?? 0) >= maxOpen) {
    return { error: `You already have ${maxOpen} open ticket(s). Please close them before opening a new one.` };
  }

  const [maxTicket] = await db
    .select({ count: count() })
    .from(ticketsTable)
    .where(eq(ticketsTable.guildId, guild.id));
  const ticketNumber = (maxTicket?.count ?? 0) + 1;

  // Derive channel name from button label: lowercase + hyphens
  const safeName = cfg.label.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const channelName = `${safeName || "ticket"}-${String(ticketNumber).padStart(4, "0")}`;

  // Merge: button-level staff roles + guild-level staff + admin roles (dedup)
  const staffRoleIds = [
    ...new Set([
      ...(cfg.staffRoleIds ?? []),
      ...(settings?.staffRoleIds ?? []),
      ...(settings?.adminRoleIds ?? []),
    ]),
  ];
  const channel = await guild.channels.create({
    name: channelName,
    type: ChannelType.GuildText,
    topic: `Ticket #${ticketNumber} | ${cfg.label} | ${username}`,
    parent: cfg.ticketCategoryId ?? undefined,
    permissionOverwrites: [
      { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
      { id: userId,   allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
      ...staffRoleIds.map(r => ({ id: r, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] })),
    ],
  });

  const [ticket] = await db
    .insert(ticketsTable)
    .values({ guildId: guild.id, channelId: channel.id, userId, username, panelId, panelName: cfg.label, status: "open", ticketNumber })
    .returning();

  const welcomeEmbed = new EmbedBuilder()
    .setTitle(`${cfg.label} — Ticket #${ticketNumber}`)
    .setDescription(cfg.welcomeMessage ?? "Welcome! A staff member will be with you shortly.\nPlease describe your issue in detail.")
    .setColor(0x7c3aed)
    .addFields(
      { name: "Category", value: cfg.label, inline: true },
      { name: "User",     value: `<@${userId}>`, inline: true },
      { name: "Ticket #", value: `#${ticketNumber}`, inline: true },
    )
    .setTimestamp();

  if (cfg.welcomeImageUrl) welcomeEmbed.setImage(cfg.welcomeImageUrl);

  const mentionParts = [`<@${userId}>`, ...staffRoleIds.map(r => `<@&${r}>`)].join(" ");
  await (channel as TextChannel).send({ content: mentionParts, embeds: [welcomeEmbed], components: [ticketActionRow(ticket!.id)] });

  await db.update(ticketPanelsTable).set({ ticketCount: ticketNumber }).where(eq(ticketPanelsTable.id, panelId));

  await sendLog(guild,
    new EmbedBuilder()
      .setTitle("🎫 Ticket Opened")
      .setColor(0x7c3aed)
      .addFields(
        { name: "Ticket",   value: `#${ticketNumber} — <#${channel.id}>`, inline: true },
        { name: "Category", value: cfg.label, inline: true },
        { name: "User",     value: `<@${userId}> (${username})`, inline: true },
      )
      .setTimestamp()
  );

  return { ticket: ticket!, channel };
}

// ─── Ticket action buttons (close / reopen / claim / unclaim) ─────────────
async function handleTicketActionButton(interaction: ButtonInteraction, action: string, ticketId: number) {
  const guild = interaction.guild!;
  const member = interaction.member as MemberLike;
  const staffCheck = await isStaff(member, guild.id);

  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(eq(ticketsTable.id, ticketId))
    .limit(1);

  if (!ticket) return interaction.reply({ content: "❌ Ticket not found.", ephemeral: true });

  // ── CLOSE ──────────────────────────────────────────────────────────────
  if (action === "close") {
    if (ticket.status === "closed") {
      return interaction.reply({ content: "This ticket is already closed.", ephemeral: true });
    }

    const settings = await getGuildSettings(guild.id);
    const canClose =
      staffCheck ||
      (settings?.allowUserClose !== false && ticket.userId === interaction.user.id);

    if (!canClose) {
      return interaction.reply({ content: "❌ You don't have permission to close this ticket.", ephemeral: true });
    }

    await db
      .update(ticketsTable)
      .set({ status: "closed", closedBy: interaction.user.id, closedAt: new Date() })
      .where(eq(ticketsTable.id, ticketId));

    const channel = interaction.channel as TextChannel;
    try {
      await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: false });
    } catch { /* permission may already be gone */ }

    const closedEmbed = new EmbedBuilder()
      .setTitle("🔒 Ticket Closed")
      .setDescription(`Closed by <@${interaction.user.id}>`)
      .setColor(0xed4245)
      .setTimestamp();

    const reopenRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`tc_reopen_${ticketId}`)
        .setLabel("🔓 Reopen")
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setCustomId(`tc_delete_${ticketId}`)
        .setLabel("🗑️ Delete")
        .setStyle(ButtonStyle.Danger),
    );

    await interaction.reply({ embeds: [closedEmbed], components: [reopenRow] });

    // Generate and store transcript
    await generateAndSaveTranscript(guild, ticket, channel, interaction.user.id);

    // Move channel to closed category — per-button config takes priority over guild fallback
    const closedSettings = await getGuildSettings(guild.id);
    let targetClosedCategory: string | null = closedSettings?.closedCategoryId ?? null;
    if (ticket.panelId) {
      const [panel] = await db.select().from(ticketPanelsTable)
        .where(eq(ticketPanelsTable.id, ticket.panelId)).limit(1);
      if (panel) {
        const btnCfgs = (panel.buttonConfigs ?? []) as CustomBtnCfg[];
        const matchedBtn = btnCfgs.find(c => c.label === ticket.panelName);
        if (matchedBtn?.closedCategoryId) targetClosedCategory = matchedBtn.closedCategoryId;
      }
    }
    if (targetClosedCategory) {
      try {
        await (channel as TextChannel).setParent(targetClosedCategory, { lockPermissions: false });
      } catch { /* category may be unavailable */ }
    }

    await sendLog(
      guild,
      new EmbedBuilder()
        .setTitle("🔒 Ticket Closed")
        .setColor(0xed4245)
        .addFields(
          { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
          { name: "Category", value: ticket.panelName ?? "N/A", inline: true },
          { name: "Closed By", value: `<@${interaction.user.id}>`, inline: true },
          { name: "User", value: `<@${ticket.userId}>`, inline: true }
        )
        .setTimestamp()
    );

  // ── REOPEN ──────────────────────────────────────────────────────────────
  } else if (action === "reopen") {
    if (!staffCheck) {
      return interaction.reply({ content: "❌ Only staff can re-open tickets.", ephemeral: true });
    }
    if (ticket.status === "open") {
      return interaction.reply({ content: "This ticket is already open.", ephemeral: true });
    }

    await db
      .update(ticketsTable)
      .set({ status: "open", closedBy: null, closedAt: null })
      .where(eq(ticketsTable.id, ticketId));

    const channel = interaction.channel as TextChannel;
    try {
      await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: true });
    } catch { /* channel may be gone */ }

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("🔓 Ticket Reopened")
          .setDescription(`Reopened by <@${interaction.user.id}>`)
          .setColor(0x57f287)
          .setTimestamp(),
      ],
      components: [ticketActionRow(ticketId)],
    });

    await sendLog(
      guild,
      new EmbedBuilder()
        .setTitle("🔓 Ticket Reopened")
        .setColor(0x57f287)
        .addFields(
          { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
          { name: "Reopened By", value: `<@${interaction.user.id}>`, inline: true },
          { name: "User", value: `<@${ticket.userId}>`, inline: true }
        )
        .setTimestamp()
    );

  // ── CLAIM ──────────────────────────────────────────────────────────────
  } else if (action === "claim") {
    if (!staffCheck) {
      return interaction.reply({ content: "❌ Only staff can claim tickets.", ephemeral: true });
    }
    if (ticket.claimedBy) {
      return interaction.reply({
        content: `❌ This ticket is already claimed by <@${ticket.claimedBy}>.`,
        ephemeral: true,
      });
    }

    await db
      .update(ticketsTable)
      .set({ claimedBy: interaction.user.id, claimedByUsername: interaction.user.username })
      .where(eq(ticketsTable.id, ticketId));

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("👤 Ticket Claimed")
          .setDescription(`<@${interaction.user.id}> is now handling this ticket.`)
          .setColor(0xfee75c)
          .setTimestamp(),
      ],
    });

    await sendLog(
      guild,
      new EmbedBuilder()
        .setTitle("👤 Ticket Claimed")
        .setColor(0xfee75c)
        .addFields(
          { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
          { name: "Claimed By", value: `<@${interaction.user.id}>`, inline: true },
          { name: "User", value: `<@${ticket.userId}>`, inline: true }
        )
        .setTimestamp()
    );

  // ── UNCLAIM ─────────────────────────────────────────────────────────────
  } else if (action === "unclaim") {
    if (!staffCheck) {
      return interaction.reply({ content: "❌ Only staff can unclaim tickets.", ephemeral: true });
    }
    if (!ticket.claimedBy) {
      return interaction.reply({ content: "This ticket is not currently claimed.", ephemeral: true });
    }

    await db
      .update(ticketsTable)
      .set({ claimedBy: null, claimedByUsername: null })
      .where(eq(ticketsTable.id, ticketId));

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("❌ Ticket Unclaimed")
          .setDescription(`<@${interaction.user.id}> removed the claim.`)
          .setColor(0x99aab5)
          .setTimestamp(),
      ],
    });

    await sendLog(
      guild,
      new EmbedBuilder()
        .setTitle("❌ Ticket Unclaimed")
        .setColor(0x99aab5)
        .addFields(
          { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
          { name: "Unclaimed By", value: `<@${interaction.user.id}>`, inline: true }
        )
        .setTimestamp()
    );

  // ── DELETE ───────────────────────────────────────────────────────────────
  } else if (action === "delete") {
    if (!staffCheck) {
      return interaction.reply({ content: "❌ Only staff can delete tickets.", ephemeral: true });
    }

    await sendLog(
      guild,
      new EmbedBuilder()
        .setTitle("🗑️ Ticket Deleted")
        .setColor(0xed4245)
        .addFields(
          { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
          { name: "Deleted By", value: `<@${interaction.user.id}>`, inline: true }
        )
        .setTimestamp()
    );

    await interaction.reply({ content: "🗑️ Deleting ticket in 5 seconds…" });
    await new Promise((r) => setTimeout(r, 5000));
    await interaction.channel?.delete().catch(() => {});
  }
}

// ─── /ticket slash command ──────────────────────────────────────────────────
async function handleTicketCommand(interaction: ChatInputCommandInteraction) {
  const subcommand = interaction.options.getSubcommand();
  const guild = interaction.guild!;
  const member = interaction.member as MemberLike;
  const staffCheck = await isStaff(member, guild.id);

  const ticket = await getTicketByChannel(interaction.channelId);

  if (!ticket) {
    return interaction.reply({
      content: "❌ This command can only be used inside a ticket channel.",
      ephemeral: true,
    });
  }

  if (subcommand === "close") {
    if (ticket.status === "closed") return interaction.reply({ content: "Ticket is already closed.", ephemeral: true });
    const settings = await getGuildSettings(guild.id);
    const canClose =
      staffCheck ||
      (settings?.allowUserClose !== false && ticket.userId === interaction.user.id);
    if (!canClose) return interaction.reply({ content: "❌ You don't have permission to close this ticket.", ephemeral: true });

    const reason = interaction.options.getString("reason") ?? "No reason provided";

    await db
      .update(ticketsTable)
      .set({ status: "closed", closedBy: interaction.user.id, closedReason: reason, closedAt: new Date() })
      .where(eq(ticketsTable.id, ticket.id));

    const channel = interaction.channel as TextChannel;
    try { await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: false }); } catch { /* */ }

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("🔒 Ticket Closed")
          .setDescription(`Closed by <@${interaction.user.id}>`)
          .addFields({ name: "Reason", value: reason })
          .setColor(0xed4245)
          .setTimestamp(),
      ],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder().setCustomId(`tc_reopen_${ticket.id}`).setLabel("🔓 Reopen").setStyle(ButtonStyle.Success),
          new ButtonBuilder().setCustomId(`tc_delete_${ticket.id}`).setLabel("🗑️ Delete").setStyle(ButtonStyle.Danger),
        ),
      ],
    });

    await generateAndSaveTranscript(guild, ticket, channel, interaction.user.id);
    await sendLog(guild, new EmbedBuilder()
      .setTitle("🔒 Ticket Closed")
      .setColor(0xed4245)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "Closed By", value: `<@${interaction.user.id}>`, inline: true },
        { name: "Reason", value: reason }
      )
      .setTimestamp());

  } else if (subcommand === "reopen") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can re-open tickets.", ephemeral: true });
    if (ticket.status === "open") return interaction.reply({ content: "Ticket is already open.", ephemeral: true });

    await db.update(ticketsTable).set({ status: "open", closedBy: null, closedAt: null }).where(eq(ticketsTable.id, ticket.id));
    const channel = interaction.channel as TextChannel;
    try { await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: true }); } catch { /* */ }

    await interaction.reply({
      embeds: [new EmbedBuilder().setTitle("🔓 Ticket Reopened").setColor(0x57f287).setTimestamp()],
      components: [ticketActionRow(ticket.id)],
    });
    await sendLog(guild, new EmbedBuilder().setTitle("🔓 Ticket Reopened").setColor(0x57f287)
      .addFields({ name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true }, { name: "By", value: `<@${interaction.user.id}>`, inline: true })
      .setTimestamp());

  } else if (subcommand === "claim") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can claim tickets.", ephemeral: true });
    if (ticket.claimedBy) return interaction.reply({ content: `Already claimed by <@${ticket.claimedBy}>.`, ephemeral: true });

    await db.update(ticketsTable).set({ claimedBy: interaction.user.id, claimedByUsername: interaction.user.username }).where(eq(ticketsTable.id, ticket.id));
    await interaction.reply({ embeds: [new EmbedBuilder().setTitle("👤 Ticket Claimed").setDescription(`<@${interaction.user.id}> is now handling this.`).setColor(0xfee75c).setTimestamp()] });
    await sendLog(guild, new EmbedBuilder().setTitle("👤 Ticket Claimed").setColor(0xfee75c)
      .addFields({ name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true }, { name: "By", value: `<@${interaction.user.id}>`, inline: true })
      .setTimestamp());

  } else if (subcommand === "unclaim") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can unclaim.", ephemeral: true });
    if (!ticket.claimedBy) return interaction.reply({ content: "Ticket is not claimed.", ephemeral: true });

    await db.update(ticketsTable).set({ claimedBy: null, claimedByUsername: null }).where(eq(ticketsTable.id, ticket.id));
    await interaction.reply({ embeds: [new EmbedBuilder().setTitle("❌ Ticket Unclaimed").setColor(0x99aab5).setTimestamp()] });
    await sendLog(guild, new EmbedBuilder().setTitle("❌ Ticket Unclaimed").setColor(0x99aab5)
      .addFields({ name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true }, { name: "By", value: `<@${interaction.user.id}>`, inline: true })
      .setTimestamp());

  } else if (subcommand === "delete") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can delete tickets.", ephemeral: true });
    await sendLog(guild, new EmbedBuilder().setTitle("🗑️ Ticket Deleted").setColor(0xed4245)
      .addFields({ name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true }, { name: "By", value: `<@${interaction.user.id}>`, inline: true })
      .setTimestamp());
    await interaction.reply({ content: "🗑️ Deleting in 5 seconds…" });
    await new Promise((r) => setTimeout(r, 5000));
    await interaction.channel?.delete().catch(() => {});

  } else if (subcommand === "add") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can add users.", ephemeral: true });
    const user = interaction.options.getUser("user", true);
    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
    await interaction.reply({ content: `✅ Added <@${user.id}> to the ticket.` });
    await sendLog(guild, new EmbedBuilder().setTitle("➕ User Added").setColor(0x57f287)
      .addFields({ name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true }, { name: "Added", value: `<@${user.id}>`, inline: true }, { name: "By", value: `<@${interaction.user.id}>`, inline: true })
      .setTimestamp());

  } else if (subcommand === "remove") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can remove users.", ephemeral: true });
    const user = interaction.options.getUser("user", true);
    if (user.id === ticket.userId) return interaction.reply({ content: "❌ Cannot remove the ticket creator.", ephemeral: true });
    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.delete(user.id);
    await interaction.reply({ content: `✅ Removed <@${user.id}> from the ticket.` });

  } else if (subcommand === "rename") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can rename tickets.", ephemeral: true });
    const name = interaction.options.getString("name", true);
    await (interaction.channel as TextChannel).setName(name);
    await interaction.reply({ content: `✅ Renamed channel to **${name}**.` });

  } else if (subcommand === "transcript") {
    if (!staffCheck) return interaction.reply({ content: "❌ Only staff can generate transcripts.", ephemeral: true });
    await interaction.deferReply({ ephemeral: true });
    await generateAndSaveTranscript(guild, ticket, interaction.channel as TextChannel, interaction.user.id);
    await interaction.editReply({ content: "✅ Transcript generated and saved." });
  }
}

// ─── Transcript ─────────────────────────────────────────────────────────────
async function generateAndSaveTranscript(
  guild: Guild,
  ticket: typeof ticketsTable.$inferSelect,
  channel: TextChannel,
  _closedById: string
) {
  try {
    const messages = await channel.messages.fetch({ limit: 100 });
    const sorted = [...messages.values()].sort((a, b) => a.createdTimestamp - b.createdTimestamp);
    const htmlContent = generateTranscriptHtml(ticket, sorted);

    const [transcript] = await db
      .insert(transcriptsTable)
      .values({
        guildId: guild.id,
        ticketId: ticket.id,
        ticketNumber: ticket.ticketNumber,
        userId: ticket.userId,
        username: ticket.username,
        panelName: ticket.panelName,
        messageCount: sorted.length,
        htmlContent,
      })
      .returning();

    const settings = await getGuildSettings(guild.id);
    if (settings?.transcriptChannelId && transcript) {
      const tc = guild.channels.cache.get(settings.transcriptChannelId) as TextChannel | undefined;
      if (tc?.isTextBased()) {
        await tc.send({
          embeds: [
            new EmbedBuilder()
              .setTitle(`📋 Transcript — Ticket #${ticket.ticketNumber}`)
              .setColor(0x5865f2)
              .addFields(
                { name: "Category", value: ticket.panelName ?? "N/A", inline: true },
                { name: "User", value: `<@${ticket.userId}> (${ticket.username})`, inline: true },
                { name: "Messages", value: String(sorted.length), inline: true }
              )
              .setTimestamp(),
          ],
        });
      }
    }
  } catch (err) {
    logger.error({ err }, "Failed to generate transcript");
  }
}

// ─── Event: ready ────────────────────────────────────────────────────────────
discordClient.once("ready", async () => {
  logger.info({ tag: discordClient.user?.tag }, "Discord bot ready");

  if (!process.env.DISCORD_CLIENT_ID) {
    logger.warn("DISCORD_CLIENT_ID not set — skipping command registration");
    return;
  }

  const rest = new REST().setToken(process.env.DISCORD_BOT_TOKEN!);
  try {
    await rest.put(Routes.applicationCommands(process.env.DISCORD_CLIENT_ID), {
      body: commands.map((c) => c.toJSON()),
    });
    logger.info("Slash commands registered globally");
  } catch (err) {
    logger.error({ err }, "Failed to register slash commands");
  }
});

// ─── Event: interactionCreate ─────────────────────────────────────────────
discordClient.on("interactionCreate", async (interaction: Interaction) => {
  try {
    if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "ticket") {
        await handleTicketCommand(interaction);
      }
      return;
    }

    if (!interaction.isButton()) return;

    const id = interaction.customId;

    // Ticket action buttons (tc_<action>_<ticketId>)
    const tcMatch = id.match(/^tc_(\w+)_(\d+)$/);
    if (tcMatch) {
      const [, action, rawId] = tcMatch;
      return handleTicketActionButton(interaction, action!, parseInt(rawId!));
    }

    // Custom panel buttons: open_panel_<panelId>_<buttonIndex>
    const panelBtnMatch = id.match(/^open_panel_(\d+)_(\d+)$/);
    if (panelBtnMatch) {
      await interaction.deferReply({ ephemeral: true });
      const panelId  = parseInt(panelBtnMatch[1]!);
      const btnIndex = parseInt(panelBtnMatch[2]!);

      const [panel] = await db
        .select()
        .from(ticketPanelsTable)
        .where(and(eq(ticketPanelsTable.id, panelId), eq(ticketPanelsTable.guildId, interaction.guild!.id)))
        .limit(1);

      if (!panel) return interaction.editReply({ content: "❌ Panel not found." });

      const configs = (panel.buttonConfigs ?? []) as CustomBtnCfg[];
      const cfg = configs[btnIndex];
      if (!cfg) return interaction.editReply({ content: "❌ Button configuration not found." });

      const result = await openCustomTicket(interaction.guild!, interaction.user.id, interaction.user.username, cfg, panelId);
      if ("error" in result) return interaction.editReply({ content: `❌ ${result.error}` });
      return interaction.editReply({ content: `✅ Your **${cfg.label}** ticket has been created: <#${result.channel.id}>` });
    }

    // Legacy category-key panel buttons: open_panel_<panelId>_<categoryKey>  (backward compat)
    const legacyCatMatch = id.match(/^open_panel_(\d+)_([a-z]+)$/);
    if (legacyCatMatch) {
      await interaction.deferReply({ ephemeral: true });
      const panelId = parseInt(legacyCatMatch[1]!);
      const catKey  = legacyCatMatch[2]! as CategoryKey;
      if (!CATEGORIES[catKey]) return interaction.editReply({ content: "❌ Unknown category." });
      const result = await openCategoryTicket(interaction.guild!, interaction.user.id, interaction.user.username, catKey);
      if ("error" in result) return interaction.editReply({ content: `❌ ${result.error}` });
      return interaction.editReply({ content: `✅ Ticket created: <#${result.channel.id}>` });
    }

    // Legacy open_ticket_<panelId> (very old panels)
    const legacyOldMatch = id.match(/^open_ticket_(\d+)$/);
    if (legacyOldMatch) {
      await interaction.deferReply({ ephemeral: true });
      const result = await openCategoryTicket(interaction.guild!, interaction.user.id, interaction.user.username, "support");
      if ("error" in result) return interaction.editReply({ content: `❌ ${result.error}` });
      return interaction.editReply({ content: `✅ Ticket created: <#${result.channel.id}>` });
    }

  } catch (err) {
    logger.error({ err }, "Interaction error");
    try {
      const reply = { content: "❌ An error occurred.", ephemeral: true };
      if (interaction.isRepliable()) {
        const i = interaction as ButtonInteraction | ChatInputCommandInteraction;
        if (i.replied || i.deferred) await i.editReply(reply);
        else await i.reply(reply);
      }
    } catch { /* best effort */ }
  }
});

// ─── Start ───────────────────────────────────────────────────────────────────
export async function startBot() {
  if (!process.env.DISCORD_BOT_TOKEN) {
    logger.warn("DISCORD_BOT_TOKEN not set — bot will not start");
    return;
  }
  await discordClient.login(process.env.DISCORD_BOT_TOKEN);
}
