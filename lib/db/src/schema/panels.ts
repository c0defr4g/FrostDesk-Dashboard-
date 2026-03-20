import { pgTable, text, integer, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const ticketPanelsTable = pgTable("ticket_panels", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  name: text("name").notNull(),
  embedTitle: text("embed_title").notNull().default("Open a Ticket"),
  embedDescription: text("embed_description").notNull().default("Click the button below to open a support ticket."),
  embedColor: text("embed_color").notNull().default("#5865F2"),
  embedImageUrl: text("embed_image_url"),
  embedThumbnailUrl: text("embed_thumbnail_url"),
  footerText: text("footer_text"),
  buttonText: text("button_text").notNull().default("Open Ticket"),
  buttonStyle: text("button_style").notNull().default("primary"),
  categoryId: text("category_id"),
  staffRoleIds: text("staff_role_ids").array().notNull().default([]),
  welcomeMessage: text("welcome_message"),
  ticketCount: integer("ticket_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertTicketPanelSchema = createInsertSchema(ticketPanelsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertTicketPanel = z.infer<typeof insertTicketPanelSchema>;
export type TicketPanel = typeof ticketPanelsTable.$inferSelect;
