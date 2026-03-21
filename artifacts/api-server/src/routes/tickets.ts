import { Router } from "express";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import { ticketsTable, ticketLogsTable } from "@workspace/db";
import { eq, and, count, desc } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth.js";
import { discordClient } from "../lib/discord-bot.js";
import { PermissionFlagsBits } from "discord.js";

const router = Router({ mergeParams: true });
router.use(requireAuth);

router.get("/", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const statusFilter = req.query.status as string | undefined;
  const claimedFilter = req.query.claimed as string | undefined;
  const search = req.query.search as string | undefined;
  const page = parseInt(req.query.page as string ?? "1");
  const limit = parseInt(req.query.limit as string ?? "20");
  const offset = (page - 1) * limit;

  const conditions = [eq(ticketsTable.guildId, guildId)];
  if (statusFilter && statusFilter !== "all") {
    conditions.push(eq(ticketsTable.status, statusFilter));
  }
  if (claimedFilter === "claimed") {
    const { isNotNull } = await import("drizzle-orm");
    conditions.push(isNotNull(ticketsTable.claimedBy));
  } else if (claimedFilter === "unclaimed") {
    const { isNull } = await import("drizzle-orm");
    conditions.push(isNull(ticketsTable.claimedBy));
  }

  const whereClause = conditions.length === 1 ? conditions[0]! : and(...conditions);

  let rows = await db
    .select()
    .from(ticketsTable)
    .where(whereClause)
    .orderBy(desc(ticketsTable.createdAt))
    .limit(limit)
    .offset(offset);

  if (search) {
    const q = search.toLowerCase();
    rows = rows.filter(
      (t) =>
        t.username.toLowerCase().includes(q) ||
        String(t.ticketNumber).includes(q)
    );
  }

  const [totalRow] = await db
    .select({ count: count() })
    .from(ticketsTable)
    .where(whereClause);

  res.json({ tickets: rows, total: totalRow?.count ?? 0, page, limit });
});

router.get("/:ticketId", async (req: Request, res: Response) => {
  const { guildId, ticketId } = req.params;
  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(and(eq(ticketsTable.id, parseInt(ticketId)), eq(ticketsTable.guildId, guildId)))
    .limit(1);

  if (!ticket) return res.status(404).json({ error: "Ticket not found" });
  res.json(ticket);
});

router.get("/:ticketId/logs", async (req: Request, res: Response) => {
  const { guildId, ticketId } = req.params;
  const logs = await db
    .select()
    .from(ticketLogsTable)
    .where(and(eq(ticketLogsTable.ticketId, parseInt(ticketId)), eq(ticketLogsTable.guildId, guildId)))
    .orderBy(desc(ticketLogsTable.createdAt));
  res.json(logs);
});

router.post("/:ticketId/actions", async (req: Request, res: Response) => {
  const { guildId, ticketId } = req.params;
  const { action } = req.body;
  const actorId = (req.session as any)?.userId ?? "unknown";
  const actorUsername = (req.session as any)?.username ?? "Dashboard";

  const [ticket] = await db
    .select()
    .from(ticketsTable)
    .where(and(eq(ticketsTable.id, parseInt(ticketId)), eq(ticketsTable.guildId, guildId)))
    .limit(1);

  if (!ticket) return res.status(404).json({ error: "Ticket not found" });

  const logAction = async (act: string, note?: string) => {
    await db.insert(ticketLogsTable).values({
      guildId,
      ticketId: ticket.id,
      ticketNumber: ticket.ticketNumber,
      action: act,
      actorId,
      actorUsername,
      note: note ?? null,
    });
  };

  if (action === "close") {
    if (ticket.status === "closed") return res.status(400).json({ error: "Ticket already closed" });
    await db.update(ticketsTable).set({ status: "closed", closedBy: actorId, closedAt: new Date() }).where(eq(ticketsTable.id, ticket.id));
    await logAction("closed", req.body.reason);
    return res.json({ success: true });
  }

  if (action === "reopen") {
    if (ticket.status === "open") return res.status(400).json({ error: "Ticket already open" });
    await db.update(ticketsTable).set({ status: "open", closedBy: null, closedAt: null }).where(eq(ticketsTable.id, ticket.id));
    await logAction("reopened");
    return res.json({ success: true });
  }

  if (action === "claim") {
    if (ticket.claimedBy) return res.status(400).json({ error: "Already claimed" });
    await db.update(ticketsTable).set({ claimedBy: actorId, claimedByUsername: actorUsername }).where(eq(ticketsTable.id, ticket.id));
    await logAction("claimed");
    return res.json({ success: true });
  }

  if (action === "unclaim") {
    if (!ticket.claimedBy) return res.status(400).json({ error: "Not claimed" });
    await db.update(ticketsTable).set({ claimedBy: null, claimedByUsername: null }).where(eq(ticketsTable.id, ticket.id));
    await logAction("unclaimed");
    return res.json({ success: true });
  }

  if (action === "delete") {
    await logAction("deleted");
    try {
      const guild = discordClient.guilds.cache.get(guildId);
      if (guild && ticket.channelId) {
        const ch = guild.channels.cache.get(ticket.channelId);
        if (ch) await ch.delete();
      }
    } catch { /* channel may already be deleted */ }
    await db.delete(ticketsTable).where(eq(ticketsTable.id, ticket.id));
    return res.json({ success: true, deleted: true });
  }

  return res.status(400).json({ error: "Unknown action" });
});

export default router;
