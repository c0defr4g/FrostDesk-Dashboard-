import { pgTable, text, integer, serial, timestamp, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const ticketPanelsTable = pgTable("ticket_panels", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  name: text("name").notNull(),

  /* ── Embed ── */
  embedTitle:        text("embed_title").notNull().default("Open a Ticket"),
  embedDescription:  text("embed_description").notNull().default("Click the button below to open a support ticket."),
  embedColor:        text("embed_color").notNull().default("#5865F2"),
  embedImageUrl:     text("embed_image_url"),
  embedThumbnailUrl: text("embed_thumbnail_url"),
  footerText:        text("footer_text"),

  /* ── Button / Category ── */
  buttonText:  text("button_text").notNull().default("Open Ticket"),
  buttonStyle: text("button_style").notNull().default("primary"),

  /**
   * Which category keys are shown as buttons on this panel.
   * Subset of: support | buyrank | partnership | complaint
   */
  enabledCategories: text("enabled_categories").array().notNull().default(["support", "buyrank", "partnership", "complaint"]),

  /** Legacy single-category override; null = use enabledCategories multi-button layout */
  categoryId: text("category_id"),

  /* ── Permissions ── */
  staffRoleIds:    text("staff_role_ids").array().notNull().default([]),
  /** Whether the ticket opener can delete their own ticket via the in-ticket buttons */
  allowUserDelete: boolean("allow_user_delete").notNull().default(false),

  /* ── Misc ── */
  welcomeMessage: text("welcome_message"),
  ticketCount:    integer("ticket_count").notNull().default(0),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertTicketPanelSchema = createInsertSchema(ticketPanelsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertTicketPanel = z.infer<typeof insertTicketPanelSchema>;
export type TicketPanel = typeof ticketPanelsTable.$inferSelect;
