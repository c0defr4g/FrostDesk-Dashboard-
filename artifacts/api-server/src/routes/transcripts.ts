import { Router } from "express";
import type { Request, Response } from "express";
import { db } from "@workspace/db";
import { transcriptsTable } from "@workspace/db";
import { eq, and, count } from "drizzle-orm";
import { requireAuth } from "../middlewares/auth.js";

const router = Router({ mergeParams: true });
router.use(requireAuth);

router.get("/", async (req: Request, res: Response) => {
  const { guildId } = req.params;
  const page = parseInt(req.query.page as string ?? "1");
  const limit = parseInt(req.query.limit as string ?? "20");
  const offset = (page - 1) * limit;

  const [transcripts, [totalRow]] = await Promise.all([
    db
      .select({
        id: transcriptsTable.id,
        guildId: transcriptsTable.guildId,
        ticketId: transcriptsTable.ticketId,
        ticketNumber: transcriptsTable.ticketNumber,
        userId: transcriptsTable.userId,
        username: transcriptsTable.username,
        panelName: transcriptsTable.panelName,
        messageCount: transcriptsTable.messageCount,
        createdAt: transcriptsTable.createdAt,
      })
      .from(transcriptsTable)
      .where(eq(transcriptsTable.guildId, guildId))
      .limit(limit)
      .offset(offset)
      .orderBy(transcriptsTable.createdAt),
    db.select({ count: count() }).from(transcriptsTable).where(eq(transcriptsTable.guildId, guildId)),
  ]);

  res.json({
    transcripts,
    total: totalRow?.count ?? 0,
    page,
    limit,
  });
});

router.get("/:transcriptId", async (req: Request, res: Response) => {
  const { guildId, transcriptId } = req.params;

  const [transcript] = await db
    .select()
    .from(transcriptsTable)
    .where(and(eq(transcriptsTable.id, parseInt(transcriptId)), eq(transcriptsTable.guildId, guildId)))
    .limit(1);

  if (!transcript) return res.status(404).json({ error: "Transcript not found" });
  res.json(transcript);
});

export default router;
