import { pgTable, text, integer, serial, timestamp } from "drizzle-orm/pg-core";

export const ticketLogsTable = pgTable("ticket_logs", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  ticketId: integer("ticket_id").notNull(),
  ticketNumber: integer("ticket_number").notNull(),
  action: text("action").notNull(),
  actorId: text("actor_id").notNull(),
  actorUsername: text("actor_username").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type TicketLog = typeof ticketLogsTable.$inferSelect;
