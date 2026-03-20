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

router.get("/", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const panels = await db
    .select()
    .from(ticketPanelsTable)
    .where(eq(ticketPanelsTable.guildId, guildId));
  res.json(panels);
});

router.post("/", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const body = req.body;

  const [panel] = await db
    .insert(ticketPanelsTable)
    .values({
      guildId,
      name: body.name,
      embedTitle: body.embedTitle ?? "Open a Ticket",
      embedDescription: body.embedDescription ?? "Click the button below to open a support ticket.",
      embedColor: body.embedColor ?? "#5865F2",
      embedImageUrl: body.embedImageUrl ?? null,
      embedThumbnailUrl: body.embedThumbnailUrl ?? null,
      footerText: body.footerText ?? null,
      buttonText: body.buttonText ?? "Open Ticket",
      buttonStyle: body.buttonStyle ?? "primary",
      categoryId: body.categoryId ?? null,
      staffRoleIds: body.staffRoleIds ?? [],
      welcomeMessage: body.welcomeMessage ?? null,
    })
    .returning();

  res.status(201).json(panel);
});

router.get("/:panelId", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;
  const [panel] = await db
    .select()
    .from(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId)), eq(ticketPanelsTable.guildId, guildId)))
    .limit(1);

  if (!panel) return res.status(404).json({ error: "Panel not found" });
  res.json(panel);
});

router.patch("/:panelId", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;
  const body = req.body;

  const updateData: Partial<typeof ticketPanelsTable.$inferInsert> = {};
  if (body.name !== undefined) updateData.name = body.name;
  if (body.embedTitle !== undefined) updateData.embedTitle = body.embedTitle;
  if (body.embedDescription !== undefined) updateData.embedDescription = body.embedDescription;
  if (body.embedColor !== undefined) updateData.embedColor = body.embedColor;
  if (body.embedImageUrl !== undefined) updateData.embedImageUrl = body.embedImageUrl;
  if (body.embedThumbnailUrl !== undefined) updateData.embedThumbnailUrl = body.embedThumbnailUrl;
  if (body.footerText !== undefined) updateData.footerText = body.footerText;
  if (body.buttonText !== undefined) updateData.buttonText = body.buttonText;
  if (body.buttonStyle !== undefined) updateData.buttonStyle = body.buttonStyle;
  if (body.categoryId !== undefined) updateData.categoryId = body.categoryId;
  if (body.staffRoleIds !== undefined) updateData.staffRoleIds = body.staffRoleIds;
  if (body.welcomeMessage !== undefined) updateData.welcomeMessage = body.welcomeMessage;

  const [updated] = await db
    .update(ticketPanelsTable)
    .set(updateData)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId)), eq(ticketPanelsTable.guildId, guildId)))
    .returning();

  if (!updated) return res.status(404).json({ error: "Panel not found" });
  res.json(updated);
});

router.delete("/:panelId", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;

  await db
    .delete(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId)), eq(ticketPanelsTable.guildId, guildId)));

  res.json({ message: "Panel deleted" });
});

router.post("/:panelId/send", async (req: Request, res: Response) => {
  const { guildId, panelId } = req.params;
  const { channelId } = req.body;

  const [panel] = await db
    .select()
    .from(ticketPanelsTable)
    .where(and(eq(ticketPanelsTable.id, parseInt(panelId)), eq(ticketPanelsTable.guildId, guildId)))
    .limit(1);

  if (!panel) return res.status(404).json({ error: "Panel not found" });

  const guild = discordClient.guilds.cache.get(guildId);
  if (!guild) return res.status(404).json({ error: "Bot is not in this server" });

  const channel = guild.channels.cache.get(channelId) as TextChannel | undefined;
  if (!channel?.isTextBased()) return res.status(400).json({ error: "Invalid channel" });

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

  await channel.send({ embeds: [embed], components: [row] });

  res.json({ message: "Panel sent successfully" });
});

export default router;
