import { Router } from "express";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import {
  guildSettingsTable,
  ticketsTable,
  ticketPanelsTable,
  transcriptsTable,
} from "@workspace/db";
import { eq, count, and, isNotNull } from "drizzle-orm";
import { discordClient } from "../lib/discord-bot.js";
import { requireAuth } from "../middlewares/auth.js";

const router = Router();
router.use(requireAuth);

const PERMISSIONS_ADMINISTRATOR = 0x8n;

function hasAdmin(permissions: string | number): boolean {
  return (BigInt(permissions) & PERMISSIONS_ADMINISTRATOR) === PERMISSIONS_ADMINISTRATOR;
}

router.get("/", async (req: Request, res: Response) => {
  const userGuilds: Array<{ id: string; name: string; icon: string | null; permissions: string }> =
    req.session!.guilds ?? [];

  const botGuildIds = new Set(discordClient.guilds.cache.keys());

  const eligible = userGuilds
    .filter((g) => hasAdmin(g.permissions) && botGuildIds.has(g.id))
    .map((g) => {
      const botGuild = discordClient.guilds.cache.get(g.id);
      return {
        id: g.id,
        name: g.name,
        icon: g.icon,
        iconUrl: g.icon
          ? `https://cdn.discordapp.com/icons/${g.id}/${g.icon}.png`
          : null,
        memberCount: botGuild?.memberCount ?? null,
        botPresent: true,
        isAdmin: true,
      };
    });

  res.json(eligible);
});

router.get("/:guildId/settings", async (req: Request, res: Response) => {
  const { guildId } = req.params;

  let [settings] = await db
    .select()
    .from(guildSettingsTable)
    .where(eq(guildSettingsTable.guildId, guildId))
    .limit(1);

  if (!settings) {
    // Auto-create default settings
    const [created] = await db
      .insert(guildSettingsTable)
      .values({ guildId })
      .returning();
    settings = created!;
  }

  res.json({
    guildId: settings.guildId,
    logChannelId: settings.logChannelId,
    transcriptChannelId: settings.transcriptChannelId,
    closedCategoryId: settings.closedCategoryId ?? null,
    staffRoleIds: settings.staffRoleIds ?? [],
    adminRoleIds: settings.adminRoleIds ?? [],
    maxOpenTickets: settings.maxOpenTickets,
    allowUserClose: settings.allowUserClose,
    ticketNameFormat: settings.ticketNameFormat,
    welcomeMessage: settings.welcomeMessage,
    buttonStyles: settings.buttonStyles ?? null,
    embedColor: settings.embedColor ?? null,
  });
});

router.patch("/:guildId/settings", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const body = req.body;

  const [existing] = await db
    .select()
    .from(guildSettingsTable)
    .where(eq(guildSettingsTable.guildId, guildId))
    .limit(1);

  const updateData: Partial<typeof guildSettingsTable.$inferInsert> = {};
  if (body.logChannelId !== undefined) updateData.logChannelId = body.logChannelId;
  if (body.transcriptChannelId !== undefined) updateData.transcriptChannelId = body.transcriptChannelId;
  if (body.closedCategoryId !== undefined) updateData.closedCategoryId = body.closedCategoryId;
  if (body.staffRoleIds !== undefined) updateData.staffRoleIds = body.staffRoleIds;
  if (body.adminRoleIds !== undefined) updateData.adminRoleIds = body.adminRoleIds;
  if (body.maxOpenTickets !== undefined) updateData.maxOpenTickets = body.maxOpenTickets;
  if (body.allowUserClose !== undefined) updateData.allowUserClose = body.allowUserClose;
  if (body.ticketNameFormat !== undefined) updateData.ticketNameFormat = body.ticketNameFormat;
  if (body.welcomeMessage   !== undefined) updateData.welcomeMessage  = body.welcomeMessage;
  if (body.buttonStyles     !== undefined) updateData.buttonStyles    = body.buttonStyles;
  if (body.embedColor       !== undefined) updateData.embedColor      = body.embedColor;

  let result;
  if (existing) {
    const [updated] = await db
      .update(guildSettingsTable)
      .set(updateData)
      .where(eq(guildSettingsTable.guildId, guildId))
      .returning();
    result = updated!;
  } else {
    const [created] = await db
      .insert(guildSettingsTable)
      .values({ guildId, ...updateData })
      .returning();
    result = created!;
  }

  res.json({
    guildId: result.guildId,
    logChannelId: result.logChannelId,
    transcriptChannelId: result.transcriptChannelId,
    closedCategoryId: result.closedCategoryId ?? null,
    staffRoleIds: result.staffRoleIds ?? [],
    adminRoleIds: result.adminRoleIds ?? [],
    maxOpenTickets: result.maxOpenTickets,
    allowUserClose: result.allowUserClose,
    ticketNameFormat: result.ticketNameFormat,
    welcomeMessage: result.welcomeMessage,
    buttonStyles:   result.buttonStyles ?? null,
    embedColor:     result.embedColor   ?? null,
  });
});

router.get("/:guildId/channels", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const guild = discordClient.guilds.cache.get(guildId);

  if (!guild) return res.status(404).json({ error: "Guild not found" });

  const text = guild.channels.cache
    .filter((c) => c.type === 0) // GUILD_TEXT
    .map((c) => ({ id: c.id, name: c.name, type: c.type, position: (c as { position?: number }).position ?? 0 }))
    .sort((a, b) => a.position - b.position);

  const categories = guild.channels.cache
    .filter((c) => c.type === 4) // GUILD_CATEGORY
    .map((c) => ({ id: c.id, name: c.name, type: c.type, position: (c as { position?: number }).position ?? 0 }))
    .sort((a, b) => a.position - b.position);

  res.json({ text, categories });
});

router.get("/:guildId/roles", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const guild = discordClient.guilds.cache.get(guildId);

  if (!guild) return res.status(404).json({ error: "Guild not found" });

  const roles = guild.roles.cache
    .filter((r) => !r.managed && r.id !== guild.id)
    .map((r) => ({ id: r.id, name: r.name, color: r.color, position: r.position }))
    .sort((a, b) => b.position - a.position);

  res.json(roles);
});

router.get("/:guildId/stats", async (req: Request, res: Response) => {
  const { guildId } = req.params;

  const [totalTickets] = await db.select({ count: count() }).from(ticketsTable).where(eq(ticketsTable.guildId, guildId));
  const [openTickets] = await db.select({ count: count() }).from(ticketsTable).where(and(eq(ticketsTable.guildId, guildId), eq(ticketsTable.status, "open")));
  const [closedTickets] = await db.select({ count: count() }).from(ticketsTable).where(and(eq(ticketsTable.guildId, guildId), eq(ticketsTable.status, "closed")));
  const [totalTranscripts] = await db.select({ count: count() }).from(transcriptsTable).where(eq(transcriptsTable.guildId, guildId));
  const [totalPanels] = await db.select({ count: count() }).from(ticketPanelsTable).where(eq(ticketPanelsTable.guildId, guildId));

  const [claimedTickets] = await db.select({ count: count() }).from(ticketsTable).where(and(eq(ticketsTable.guildId, guildId), isNotNull(ticketsTable.claimedBy)));

  res.json({
    totalTickets: totalTickets?.count ?? 0,
    openTickets: openTickets?.count ?? 0,
    closedTickets: closedTickets?.count ?? 0,
    claimedTickets: claimedTickets?.count ?? 0,
    totalTranscripts: totalTranscripts?.count ?? 0,
    totalPanels: totalPanels?.count ?? 0,
  });
});

export default router;
