import { Router } from "express";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import { ticketPanelsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { discordClient } from "../lib/discord-bot.js";
import { requireAuth } from "../middlewares/auth.js";
import {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  type TextChannel,
} from "discord.js";

const router = Router({ mergeParams: true });
router.use(requireAuth);

/* ─── GET all panels ────────────────────────────────────────────────────────  */
router.get("/", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const panels = await db
    .select()
    .from(ticketPanelsTable)
    .where(eq(ticketPanelsTable.guildId, guildId));
  res.json(panels);
});

/* ─── CREATE panel ──────────────────────────────────────────────────────────  */
router.post("/", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const body = req.body;

  const [panel] = await db
    .insert(ticketPanelsTable)
    .values({
      guildId,
      name:               body.name,
      embedTitle:         body.embedTitle         ?? "Open a Ticket",
      embedDescription:   body.embedDescription   ?? "Click the button below to open a support ticket.",
      embedColor:         body.embedColor         ?? "#5865F2",
      embedImageUrl:      body.embedImageUrl      ?? null,
      embedThumbnailUrl:  body.embedThumbnailUrl  ?? null,
      footerText:         body.footerText         ?? null,
      buttonText:         body.buttonText         ?? "Open Ticket",
      buttonStyle:        body.buttonStyle        ?? "primary",
      buttonConfigs:      body.buttonConfigs      ?? [],
      enabledCategories:  body.enabledCategories  ?? [],
      categoryId:         body.categoryId         ?? null,
      staffRoleIds:       body.staffRoleIds        ?? [],
      allowUserDelete:    body.allowUserDelete     ?? false,
      claimEnabled:       body.claimEnabled        ?? false,
      welcomeMessage:     body.welcomeMessage      ?? null,
    })
    .returning();

  res.status(201).json(panel);
});

/* ─── GET single panel ──────────────────────────────────────────────────────  */
router.get("/:panelId", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;
  const [panel] = await db
    .select()
    .from(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId!)), eq(ticketPanelsTable.guildId, guildId!)))
    .limit(1);

  if (!panel) return res.status(404).json({ error: "Panel not found" });
  res.json(panel);
});

/* ─── UPDATE panel ──────────────────────────────────────────────────────────  */
router.patch("/:panelId", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;
  const body = req.body;

  const upd: Partial<typeof ticketPanelsTable.$inferInsert> = {};
  if (body.name              !== undefined) upd.name              = body.name;
  if (body.embedTitle        !== undefined) upd.embedTitle        = body.embedTitle;
  if (body.embedDescription  !== undefined) upd.embedDescription  = body.embedDescription;
  if (body.embedColor        !== undefined) upd.embedColor        = body.embedColor;
  if (body.embedImageUrl     !== undefined) upd.embedImageUrl     = body.embedImageUrl;
  if (body.embedThumbnailUrl !== undefined) upd.embedThumbnailUrl = body.embedThumbnailUrl;
  if (body.footerText        !== undefined) upd.footerText        = body.footerText;
  if (body.buttonText        !== undefined) upd.buttonText        = body.buttonText;
  if (body.buttonStyle       !== undefined) upd.buttonStyle       = body.buttonStyle;
  if (body.enabledCategories !== undefined) upd.enabledCategories = body.enabledCategories;
  if (body.categoryId        !== undefined) upd.categoryId        = body.categoryId;
  if (body.staffRoleIds      !== undefined) upd.staffRoleIds      = body.staffRoleIds;
  if (body.allowUserDelete   !== undefined) upd.allowUserDelete   = body.allowUserDelete;
  if (body.claimEnabled      !== undefined) upd.claimEnabled      = body.claimEnabled;
  if (body.welcomeMessage    !== undefined) upd.welcomeMessage    = body.welcomeMessage;

  const [updated] = await db
    .update(ticketPanelsTable)
    .set(upd)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId!)), eq(ticketPanelsTable.guildId, guildId!)))
    .returning();

  if (!updated) return res.status(404).json({ error: "Panel not found" });
  res.json(updated);
});

/* ─── DELETE panel ──────────────────────────────────────────────────────────  */
router.delete("/:panelId", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;
  await db
    .delete(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId!)), eq(ticketPanelsTable.guildId, guildId!)));
  res.json({ message: "Panel deleted" });
});

/* ─── SEND panel to channel ─────────────────────────────────────────────────  */
router.post("/:panelId/send", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;
  const { channelId } = req.body;

  const [panel] = await db
    .select()
    .from(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId!)), eq(ticketPanelsTable.guildId, guildId!)))
    .limit(1);

  if (!panel) return res.status(404).json({ error: "Panel not found" });

  const guild = discordClient.guilds.cache.get(guildId!);
  if (!guild) return res.status(404).json({ error: "Bot is not in this server" });

  const channel = guild.channels.cache.get(channelId) as TextChannel | undefined;
  if (!channel?.isTextBased()) return res.status(400).json({ error: "Invalid channel" });

  /* ── Build embed ── */
  const color = parseInt(panel.embedColor.replace("#", ""), 16);
  const embed = new EmbedBuilder()
    .setTitle(panel.embedTitle)
    .setDescription(panel.embedDescription)
    .setColor(isNaN(color) ? 0x5865f2 : color);

  if (panel.embedImageUrl)     embed.setImage(panel.embedImageUrl);
  if (panel.embedThumbnailUrl) embed.setThumbnail(panel.embedThumbnailUrl);
  if (panel.footerText)        embed.setFooter({ text: panel.footerText });

  /* ── Build buttons from buttonConfigs ── */
  const styleMap: Record<string, ButtonStyle> = {
    primary: ButtonStyle.Primary,
    secondary: ButtonStyle.Secondary,
    success: ButtonStyle.Success,
    danger: ButtonStyle.Danger,
  };

  type BtnCfg = { id?: string; label: string; style?: string; emoji?: string };
  const configs = ((panel.buttonConfigs ?? []) as BtnCfg[]).slice(0, 5);

  let row: ActionRowBuilder<ButtonBuilder>;

  if (configs.length === 0) {
    // Fallback: single generic button
    row = new ActionRowBuilder<ButtonBuilder>().addComponents(
      new ButtonBuilder()
        .setCustomId(`open_ticket_${panel.id}`)
        .setLabel(panel.buttonText || "Open Ticket")
        .setStyle(styleMap[panel.buttonStyle] ?? ButtonStyle.Primary)
    );
  } else {
    const buttons = configs.map((cfg, idx) =>
      new ButtonBuilder()
        .setCustomId(`open_panel_${panel.id}_${idx}`)
        .setLabel(`${cfg.emoji ? cfg.emoji + " " : ""}${cfg.label}`)
        .setStyle(styleMap[cfg.style ?? "primary"] ?? ButtonStyle.Primary)
    );
    row = new ActionRowBuilder<ButtonBuilder>().addComponents(...buttons);
  }

  await channel.send({ embeds: [embed], components: [row] });
  res.json({ message: "Panel sent successfully" });
});

export default router;
