import { Router } from "express";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import { ticketsTable } from "@workspace/db";
import { eq, and, count } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth.js";

const router = Router({ mergeParams: true });
router.use(requireAuth);

router.get("/", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const statusFilter = req.query.status as string | undefined;
  const page = parseInt(req.query.page as string ?? "1");
  const limit = parseInt(req.query.limit as string ?? "20");
  const offset = (page - 1) * limit;

  const conditions = [eq(ticketsTable.guildId, guildId)];
  if (statusFilter && statusFilter !== "all") {
    conditions.push(eq(ticketsTable.status, statusFilter));
  }

  const whereClause = conditions.length === 1 ? conditions[0]! : and(...conditions);

  const [tickets, [totalRow]] = await Promise.all([
    db.select().from(ticketsTable).where(whereClause).limit(limit).offset(offset).orderBy(ticketsTable.createdAt),
    db.select({ count: count() }).from(ticketsTable).where(whereClause),
  ]);

  res.json({
    tickets,
    total: totalRow?.count ?? 0,
    page,
    limit,
  });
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

export default router;
