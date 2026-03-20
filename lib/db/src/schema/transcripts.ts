import { pgTable, text, integer, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const transcriptsTable = pgTable("transcripts", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  ticketId: integer("ticket_id").notNull(),
  ticketNumber: integer("ticket_number").notNull(),
  userId: text("user_id").notNull(),
  username: text("username").notNull(),
  panelName: text("panel_name"),
  messageCount: integer("message_count").notNull().default(0),
  htmlContent: text("html_content"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertTranscriptSchema = createInsertSchema(transcriptsTable).omit({ id: true, createdAt: true });
export type InsertTranscript = z.infer<typeof insertTranscriptSchema>;
export type Transcript = typeof transcriptsTable.$inferSelect;
