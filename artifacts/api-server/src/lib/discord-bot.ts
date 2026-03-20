import {
  Client,
  GatewayIntentBits,
  Partials,
  Collection,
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
import { eq, and, count, desc } from "drizzle-orm";
import { logger } from "./logger.js";
import { generateTranscriptHtml } from "./transcript.js";

export const discordClient = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
  partials: [Partials.Channel],
});

const commands = [
  new SlashCommandBuilder()
    .setName("ticket")
    .setDescription("Ticket management commands")
    .addSubcommand((sub) =>
      sub.setName("close").setDescription("Close the current ticket").addStringOption((opt) =>
        opt.setName("reason").setDescription("Reason for closing").setRequired(false)
      )
    )
    .addSubcommand((sub) =>
      sub.setName("reopen").setDescription("Re-open a closed ticket")
    )
    .addSubcommand((sub) =>
      sub.setName("claim").setDescription("Claim this ticket")
    )
    .addSubcommand((sub) =>
      sub.setName("unclaim").setDescription("Unclaim this ticket")
    )
    .addSubcommand((sub) =>
      sub.setName("delete").setDescription("Delete this ticket channel")
    )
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

  new SlashCommandBuilder()
    .setName("panel")
    .setDescription("Send a ticket panel")
    .addStringOption((opt) =>
      opt.setName("name").setDescription("Panel name to send").setRequired(true)
    )
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild),
];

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

async function isStaff(
  member: { roles: { cache: Map<string, unknown> }; permissions: { has: (perm: bigint) => boolean } },
  guildId: string,
  panelStaffRoleIds?: string[]
): Promise<boolean> {
  if (member.permissions.has(PermissionFlagsBits.Administrator)) return true;

  const settings = await getGuildSettings(guildId);
  const staffRoles = [
    ...(settings?.staffRoleIds ?? []),
    ...(settings?.adminRoleIds ?? []),
    ...(panelStaffRoleIds ?? []),
  ];

  return staffRoles.some((roleId) => member.roles.cache.has(roleId));
}

async function sendLog(guild: Guild, embed: EmbedBuilder) {
  const settings = await getGuildSettings(guild.id);
  if (!settings?.logChannelId) return;

  try {
    const channel = guild.channels.cache.get(settings.logChannelId) as TextChannel | undefined;
    if (channel?.isTextBased()) {
      await channel.send({ embeds: [embed] });
    }
  } catch {
    // Log channel might not be accessible
  }
}

async function openTicket(
  guild: Guild,
  userId: string,
  username: string,
  panel: typeof ticketPanelsTable.$inferSelect
) {
  const settings = await getGuildSettings(guild.id);
  const maxOpen = settings?.maxOpenTickets ?? 1;

  // Check existing open tickets for this user in this guild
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
    return { error: `You already have ${maxOpen} open ticket(s). Please wait for them to be resolved.` };
  }

  // Get the next ticket number for this guild
  const [maxTicket] = await db
    .select({ count: count() })
    .from(ticketsTable)
    .where(eq(ticketsTable.guildId, guild.id));

  const ticketNumber = (maxTicket?.count ?? 0) + 1;

  const nameFormat = settings?.ticketNameFormat ?? "ticket-{number}";
  const channelName = nameFormat.replace("{number}", String(ticketNumber).padStart(4, "0"));

  const channelOptions: Parameters<Guild["channels"]["create"]>[0] = {
    name: channelName,
    type: ChannelType.GuildText,
    topic: `Ticket #${ticketNumber} | ${username}`,
  };

  if (panel.categoryId) {
    channelOptions.parent = panel.categoryId;
  }

  const staffRoleIds = [...(settings?.staffRoleIds ?? []), ...(panel.staffRoleIds ?? [])];
  channelOptions.permissionOverwrites = [
    { id: guild.id, deny: [PermissionFlagsBits.ViewChannel] },
    { id: userId, allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory] },
    ...staffRoleIds.map((roleId) => ({
      id: roleId,
      allow: [PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory],
    })),
  ];

  const channel = await guild.channels.create(channelOptions);

  const [ticket] = await db
    .insert(ticketsTable)
    .values({
      guildId: guild.id,
      channelId: channel.id,
      userId,
      username,
      panelId: panel.id,
      panelName: panel.name,
      status: "open",
      ticketNumber,
    })
    .returning();

  // Increment panel ticket count
  await db
    .update(ticketPanelsTable)
    .set({ ticketCount: panel.ticketCount + 1 })
    .where(eq(ticketPanelsTable.id, panel.id));

  // Send welcome embed
  const welcomeMessage = panel.welcomeMessage ?? settings?.welcomeMessage ?? "Welcome! Support staff will be with you shortly.";

  const embed = new EmbedBuilder()
    .setTitle(`Ticket #${ticketNumber}`)
    .setDescription(welcomeMessage)
    .setColor(0x5865f2)
    .addFields(
      { name: "User", value: `<@${userId}>`, inline: true },
      { name: "Panel", value: panel.name, inline: true }
    )
    .setTimestamp();

  const closeRow = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`ticket_close_${ticket!.id}`)
      .setLabel("Close Ticket")
      .setStyle(ButtonStyle.Danger)
      .setEmoji("🔒"),
    new ButtonBuilder()
      .setCustomId(`ticket_claim_${ticket!.id}`)
      .setLabel("Claim")
      .setStyle(ButtonStyle.Secondary)
      .setEmoji("👋")
  );

  await (channel as TextChannel).send({
    content: `<@${userId}> ${staffRoleIds.map((r) => `<@&${r}>`).join(" ")}`,
    embeds: [embed],
    components: [closeRow],
  });

  // Send log
  await sendLog(
    guild,
    new EmbedBuilder()
      .setTitle("🎫 Ticket Opened")
      .setColor(0x57f287)
      .addFields(
        { name: "Ticket", value: `#${ticketNumber} — <#${channel.id}>`, inline: true },
        { name: "User", value: `<@${userId}> (${username})`, inline: true },
        { name: "Panel", value: panel.name, inline: true }
      )
      .setTimestamp()
  );

  return { ticket: ticket!, channel };
}

async function handleOpenTicketButton(interaction: ButtonInteraction, panelId: number) {
  await interaction.deferReply({ ephemeral: true });

  const guild = interaction.guild!;
  const panel = await db
    .select()
    .from(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.id, panelId), eq(ticketPanelsTable.guildId, guild.id)))
    .limit(1)
    .then((r) => r[0]);

  if (!panel) {
    return interaction.editReply({ content: "Panel not found." });
  }

  const result = await openTicket(
    guild,
    interaction.user.id,
    interaction.user.username,
    panel
  );

  if ("error" in result) {
    return interaction.editReply({ content: result.error });
  }

  await interaction.editReply({ content: `Your ticket has been created: <#${result.channel.id}>` });
}

async function handleTicketCommand(interaction: ChatInputCommandInteraction) {
  const subcommand = interaction.options.getSubcommand();
  const guild = interaction.guild!;
  const channelId = interaction.channelId;

  const ticket = await getTicketByChannel(channelId);

  if (!ticket && !["transcript"].includes(subcommand)) {
    return interaction.reply({ content: "This command can only be used inside a ticket channel.", ephemeral: true });
  }

  const member = interaction.member as { roles: { cache: Map<string, unknown> }; permissions: { has: (perm: bigint) => boolean } };
  const staffCheck = await isStaff(member, guild.id, ticket?.panelId ? [] : []);

  if (subcommand === "close") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (ticket.status === "closed") return interaction.reply({ content: "Ticket is already closed.", ephemeral: true });

    const settings = await getGuildSettings(guild.id);
    if (!staffCheck && !settings?.allowUserClose && ticket.userId !== interaction.user.id) {
      return interaction.reply({ content: "You don't have permission to close this ticket.", ephemeral: true });
    }

    const reason = interaction.options.getString("reason") ?? "No reason provided";

    await db.update(ticketsTable).set({
      status: "closed",
      closedBy: interaction.user.id,
      closedReason: reason,
      closedAt: new Date(),
    }).where(eq(ticketsTable.id, ticket.id));

    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: false });

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("🔒 Ticket Closed")
          .setDescription(`Ticket closed by <@${interaction.user.id}>`)
          .addFields({ name: "Reason", value: reason })
          .setColor(0xed4245)
          .setTimestamp(),
      ],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`ticket_reopen_${ticket.id}`)
            .setLabel("Re-open")
            .setStyle(ButtonStyle.Success)
            .setEmoji("🔓"),
          new ButtonBuilder()
            .setCustomId(`ticket_delete_${ticket.id}`)
            .setLabel("Delete")
            .setStyle(ButtonStyle.Danger)
            .setEmoji("🗑️")
        ),
      ],
    });

    // Generate transcript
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
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can re-open tickets.", ephemeral: true });
    if (ticket.status === "open") return interaction.reply({ content: "Ticket is already open.", ephemeral: true });

    await db.update(ticketsTable).set({ status: "open", closedBy: null, closedAt: null }).where(eq(ticketsTable.id, ticket.id));

    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: true });

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("🔓 Ticket Re-opened")
          .setColor(0x57f287)
          .setTimestamp(),
      ],
    });

    await sendLog(guild, new EmbedBuilder()
      .setTitle("🔓 Ticket Re-opened")
      .setColor(0x57f287)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "Reopened By", value: `<@${interaction.user.id}>`, inline: true }
      )
      .setTimestamp());
  } else if (subcommand === "claim") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can claim tickets.", ephemeral: true });
    if (ticket.claimedBy) return interaction.reply({ content: `Ticket is already claimed by <@${ticket.claimedBy}>.`, ephemeral: true });

    await db.update(ticketsTable).set({
      claimedBy: interaction.user.id,
      claimedByUsername: interaction.user.username,
    }).where(eq(ticketsTable.id, ticket.id));

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("👋 Ticket Claimed")
          .setDescription(`<@${interaction.user.id}> has claimed this ticket.`)
          .setColor(0xfee75c)
          .setTimestamp(),
      ],
    });

    await sendLog(guild, new EmbedBuilder()
      .setTitle("👋 Ticket Claimed")
      .setColor(0xfee75c)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "Claimed By", value: `<@${interaction.user.id}>`, inline: true }
      )
      .setTimestamp());
  } else if (subcommand === "unclaim") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can unclaim tickets.", ephemeral: true });
    if (!ticket.claimedBy) return interaction.reply({ content: "Ticket is not claimed.", ephemeral: true });

    await db.update(ticketsTable).set({ claimedBy: null, claimedByUsername: null }).where(eq(ticketsTable.id, ticket.id));

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("Ticket Unclaimed")
          .setColor(0x99aab5)
          .setTimestamp(),
      ],
    });
  } else if (subcommand === "delete") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can delete tickets.", ephemeral: true });

    await interaction.reply({ content: "Deleting ticket in 5 seconds...", ephemeral: false });

    await sendLog(guild, new EmbedBuilder()
      .setTitle("🗑️ Ticket Deleted")
      .setColor(0xed4245)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "Deleted By", value: `<@${interaction.user.id}>`, inline: true }
      )
      .setTimestamp());

    await new Promise((r) => setTimeout(r, 5000));
    await interaction.channel?.delete();
  } else if (subcommand === "add") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can add users.", ephemeral: true });

    const user = interaction.options.getUser("user", true);
    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(user.id, {
      ViewChannel: true,
      SendMessages: true,
      ReadMessageHistory: true,
    });

    await interaction.reply({ content: `Added <@${user.id}> to the ticket.` });

    await sendLog(guild, new EmbedBuilder()
      .setTitle("➕ User Added to Ticket")
      .setColor(0x57f287)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "User Added", value: `<@${user.id}>`, inline: true },
        { name: "By", value: `<@${interaction.user.id}>`, inline: true }
      )
      .setTimestamp());
  } else if (subcommand === "remove") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can remove users.", ephemeral: true });

    const user = interaction.options.getUser("user", true);
    if (user.id === ticket.userId) {
      return interaction.reply({ content: "Cannot remove the ticket creator.", ephemeral: true });
    }

    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.delete(user.id);

    await interaction.reply({ content: `Removed <@${user.id}> from the ticket.` });

    await sendLog(guild, new EmbedBuilder()
      .setTitle("➖ User Removed from Ticket")
      .setColor(0xed4245)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "User Removed", value: `<@${user.id}>`, inline: true }
      )
      .setTimestamp());
  } else if (subcommand === "rename") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can rename tickets.", ephemeral: true });

    const name = interaction.options.getString("name", true);
    const channel = interaction.channel as TextChannel;
    await channel.setName(name);

    await interaction.reply({ content: `Renamed ticket channel to **${name}**.` });
  } else if (subcommand === "transcript") {
    if (!ticket) return interaction.reply({ content: "Not a ticket channel.", ephemeral: true });
    if (!staffCheck) return interaction.reply({ content: "Only staff can generate transcripts.", ephemeral: true });

    await interaction.deferReply({ ephemeral: true });
    const channel = interaction.channel as TextChannel;
    await generateAndSaveTranscript(guild, ticket, channel, interaction.user.id);
    await interaction.editReply({ content: "Transcript generated and saved." });
  }
}

async function generateAndSaveTranscript(
  guild: Guild,
  ticket: typeof ticketsTable.$inferSelect,
  channel: TextChannel,
  closedById: string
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
      const transcriptChannel = guild.channels.cache.get(settings.transcriptChannelId) as TextChannel | undefined;
      if (transcriptChannel?.isTextBased()) {
        await transcriptChannel.send({
          embeds: [
            new EmbedBuilder()
              .setTitle(`📋 Transcript — Ticket #${ticket.ticketNumber}`)
              .setColor(0x5865f2)
              .addFields(
                { name: "User", value: `<@${ticket.userId}> (${ticket.username})`, inline: true },
                { name: "Panel", value: ticket.panelName ?? "N/A", inline: true },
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

async function handlePanelCommand(interaction: ChatInputCommandInteraction) {
  const guild = interaction.guild!;
  const panelName = interaction.options.getString("name", true);

  const [panel] = await db
    .select()
    .from(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.guildId, guild.id), eq(ticketPanelsTable.name, panelName)))
    .limit(1);

  if (!panel) {
    return interaction.reply({ content: `Panel "${panelName}" not found.`, ephemeral: true });
  }

  const color = parseInt(panel.embedColor.replace("#", ""), 16);
  const embed = new EmbedBuilder()
    .setTitle(panel.embedTitle)
    .setDescription(panel.embedDescription)
    .setColor(isNaN(color) ? 0x5865f2 : color);

  if (panel.embedImageUrl) embed.setImage(panel.embedImageUrl);
  if (panel.embedThumbnailUrl) embed.setThumbnail(panel.embedThumbnailUrl);
  if (panel.footerText) embed.setFooter({ text: panel.footerText });

  const styleMap: Record<string, ButtonStyle> = {
    primary: ButtonStyle.Primary,
    secondary: ButtonStyle.Secondary,
    success: ButtonStyle.Success,
    danger: ButtonStyle.Danger,
  };

  const row = new ActionRowBuilder<ButtonBuilder>().addComponents(
    new ButtonBuilder()
      .setCustomId(`open_ticket_${panel.id}`)
      .setLabel(panel.buttonText)
      .setStyle(styleMap[panel.buttonStyle] ?? ButtonStyle.Primary)
  );

  await interaction.reply({ embeds: [embed], components: [row] });
}

async function handleButtonInteraction(interaction: ButtonInteraction) {
  const customId = interaction.customId;

  if (customId.startsWith("open_ticket_")) {
    const panelId = parseInt(customId.replace("open_ticket_", ""));
    await handleOpenTicketButton(interaction, panelId);
  } else if (customId.startsWith("ticket_close_")) {
    const ticketId = parseInt(customId.replace("ticket_close_", ""));
    const [ticket] = await db.select().from(ticketsTable).where(eq(ticketsTable.id, ticketId)).limit(1);
    if (!ticket) return interaction.reply({ content: "Ticket not found.", ephemeral: true });

    const guild = interaction.guild!;
    const settings = await getGuildSettings(guild.id);
    const member = interaction.member as { roles: { cache: Map<string, unknown> }; permissions: { has: (perm: bigint) => boolean } };
    const staffCheck = await isStaff(member, guild.id);

    if (!staffCheck && !settings?.allowUserClose && ticket.userId !== interaction.user.id) {
      return interaction.reply({ content: "You don't have permission to close this ticket.", ephemeral: true });
    }

    await db.update(ticketsTable).set({
      status: "closed",
      closedBy: interaction.user.id,
      closedAt: new Date(),
    }).where(eq(ticketsTable.id, ticketId));

    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: false });

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("🔒 Ticket Closed")
          .setDescription(`Closed by <@${interaction.user.id}>`)
          .setColor(0xed4245)
          .setTimestamp(),
      ],
      components: [
        new ActionRowBuilder<ButtonBuilder>().addComponents(
          new ButtonBuilder()
            .setCustomId(`ticket_reopen_${ticketId}`)
            .setLabel("Re-open")
            .setStyle(ButtonStyle.Success)
            .setEmoji("🔓"),
          new ButtonBuilder()
            .setCustomId(`ticket_delete_${ticketId}`)
            .setLabel("Delete")
            .setStyle(ButtonStyle.Danger)
            .setEmoji("🗑️")
        ),
      ],
    });

    await generateAndSaveTranscript(guild, ticket, channel, interaction.user.id);
    await sendLog(guild, new EmbedBuilder()
      .setTitle("🔒 Ticket Closed")
      .setColor(0xed4245)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "Closed By", value: `<@${interaction.user.id}>`, inline: true }
      )
      .setTimestamp());
  } else if (customId.startsWith("ticket_reopen_")) {
    const ticketId = parseInt(customId.replace("ticket_reopen_", ""));
    const [ticket] = await db.select().from(ticketsTable).where(eq(ticketsTable.id, ticketId)).limit(1);
    if (!ticket) return interaction.reply({ content: "Ticket not found.", ephemeral: true });

    const member = interaction.member as { roles: { cache: Map<string, unknown> }; permissions: { has: (perm: bigint) => boolean } };
    const staffCheck = await isStaff(member, interaction.guild!.id);
    if (!staffCheck) return interaction.reply({ content: "Only staff can re-open tickets.", ephemeral: true });

    await db.update(ticketsTable).set({ status: "open", closedBy: null, closedAt: null }).where(eq(ticketsTable.id, ticketId));

    const channel = interaction.channel as TextChannel;
    await channel.permissionOverwrites.edit(ticket.userId, { SendMessages: true });

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("🔓 Ticket Re-opened")
          .setColor(0x57f287)
          .setTimestamp(),
      ],
    });

    await sendLog(interaction.guild!, new EmbedBuilder()
      .setTitle("🔓 Ticket Re-opened")
      .setColor(0x57f287)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "Reopened By", value: `<@${interaction.user.id}>`, inline: true }
      )
      .setTimestamp());
  } else if (customId.startsWith("ticket_delete_")) {
    const ticketId = parseInt(customId.replace("ticket_delete_", ""));
    const member = interaction.member as { roles: { cache: Map<string, unknown> }; permissions: { has: (perm: bigint) => boolean } };
    const staffCheck = await isStaff(member, interaction.guild!.id);
    if (!staffCheck) return interaction.reply({ content: "Only staff can delete tickets.", ephemeral: true });

    const [ticket] = await db.select().from(ticketsTable).where(eq(ticketsTable.id, ticketId)).limit(1);

    await interaction.reply({ content: "Deleting ticket in 5 seconds..." });
    if (ticket) {
      await sendLog(interaction.guild!, new EmbedBuilder()
        .setTitle("🗑️ Ticket Deleted")
        .setColor(0xed4245)
        .addFields(
          { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
          { name: "Deleted By", value: `<@${interaction.user.id}>`, inline: true }
        )
        .setTimestamp());
    }
    await new Promise((r) => setTimeout(r, 5000));
    await interaction.channel?.delete();
  } else if (customId.startsWith("ticket_claim_")) {
    const ticketId = parseInt(customId.replace("ticket_claim_", ""));
    const [ticket] = await db.select().from(ticketsTable).where(eq(ticketsTable.id, ticketId)).limit(1);
    if (!ticket) return interaction.reply({ content: "Ticket not found.", ephemeral: true });

    const member = interaction.member as { roles: { cache: Map<string, unknown> }; permissions: { has: (perm: bigint) => boolean } };
    const staffCheck = await isStaff(member, interaction.guild!.id);
    if (!staffCheck) return interaction.reply({ content: "Only staff can claim tickets.", ephemeral: true });

    if (ticket.claimedBy) {
      return interaction.reply({ content: `Already claimed by <@${ticket.claimedBy}>.`, ephemeral: true });
    }

    await db.update(ticketsTable).set({
      claimedBy: interaction.user.id,
      claimedByUsername: interaction.user.username,
    }).where(eq(ticketsTable.id, ticketId));

    await interaction.reply({
      embeds: [
        new EmbedBuilder()
          .setTitle("👋 Ticket Claimed")
          .setDescription(`<@${interaction.user.id}> has claimed this ticket.`)
          .setColor(0xfee75c)
          .setTimestamp(),
      ],
    });

    await sendLog(interaction.guild!, new EmbedBuilder()
      .setTitle("👋 Ticket Claimed")
      .setColor(0xfee75c)
      .addFields(
        { name: "Ticket", value: `#${ticket.ticketNumber}`, inline: true },
        { name: "Claimed By", value: `<@${interaction.user.id}>`, inline: true }
      )
      .setTimestamp());
  }
}

discordClient.once("ready", async () => {
  logger.info({ tag: discordClient.user?.tag }, "Discord bot ready");

  if (!process.env.DISCORD_CLIENT_ID) {
    logger.error("DISCORD_CLIENT_ID not set, skipping command registration");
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

discordClient.on("interactionCreate", async (interaction: Interaction) => {
  try {
    if (interaction.isButton()) {
      await handleButtonInteraction(interaction);
    } else if (interaction.isChatInputCommand()) {
      if (interaction.commandName === "ticket") {
        await handleTicketCommand(interaction);
      } else if (interaction.commandName === "panel") {
        await handlePanelCommand(interaction);
      }
    }
  } catch (err) {
    logger.error({ err }, "Error handling interaction");
    try {
      const reply = { content: "An error occurred processing this interaction.", ephemeral: true };
      if (interaction.isRepliable()) {
        if ((interaction as ButtonInteraction | ChatInputCommandInteraction).replied || (interaction as ButtonInteraction | ChatInputCommandInteraction).deferred) {
          await (interaction as ButtonInteraction | ChatInputCommandInteraction).editReply(reply);
        } else {
          await (interaction as ButtonInteraction | ChatInputCommandInteraction).reply(reply);
        }
      }
    } catch {
      // Best effort
    }
  }
});

export async function startBot() {
  if (!process.env.DISCORD_BOT_TOKEN) {
    logger.warn("DISCORD_BOT_TOKEN not set, bot will not start");
    return;
  }
  await discordClient.login(process.env.DISCORD_BOT_TOKEN);
}
