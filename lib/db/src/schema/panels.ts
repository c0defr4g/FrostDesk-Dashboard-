import { pgTable, text, integer, serial, timestamp, boolean, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

/** A single custom button on a ticket panel */
export interface PanelButtonConfig {
  id: string;           // uuid (client-generated)
  label: string;        // Button text shown in Discord
  style: "primary" | "secondary" | "success" | "danger";
  emoji?: string;       // Optional emoji prefix
  welcomeMessage: string;          // Message shown when this ticket opens
  welcomeImageUrl?: string;        // Image embedded in the welcome message
  ticketCategoryId?: string | null;    // Discord category where ticket channel is created
  closedCategoryId?: string | null;    // Discord category where channel moves on close
  staffRoleIds?: string[];             // Roles that can see/manage tickets from this button
}

export const ticketPanelsTable = pgTable("ticket_panels", {
  id: serial("id").primaryKey(),
  guildId: text("guild_id").notNull(),
  name: text("name").notNull(),

  /* ── Embed ── */
  embedTitle:        text("embed_title").notNull().default("Open a Ticket"),
  embedDescription:  text("embed_description").notNull().default("Click the button below to open a ticket."),
  embedColor:        text("embed_color").notNull().default("#5865F2"),
  embedImageUrl:     text("embed_image_url"),
  embedThumbnailUrl: text("embed_thumbnail_url"),
  footerText:        text("footer_text"),

  /**
   * Custom button configurations — each entry becomes one Discord button.
   * Replaces the old `enabledCategories` fixed-category approach.
   * Up to 5 buttons (Discord action-row limit).
   */
  buttonConfigs: json("button_configs").$type<PanelButtonConfig[]>().default([]),

  /* ── Kept for backward compat (legacy single-button panels) ── */
  buttonText:  text("button_text").notNull().default("Open Ticket"),
  buttonStyle: text("button_style").notNull().default("primary"),
  enabledCategories: text("enabled_categories").array().notNull().default([]),
  categoryId:  text("category_id"),

  /* ── Permissions ── */
  staffRoleIds:    text("staff_role_ids").array().notNull().default([]),
  allowUserDelete: boolean("allow_user_delete").notNull().default(false),
  claimEnabled:    boolean("claim_enabled").notNull().default(false),

  /* ── Misc ── */
  welcomeMessage: text("welcome_message"),
  ticketCount:    integer("ticket_count").notNull().default(0),

  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertTicketPanelSchema = createInsertSchema(ticketPanelsTable).omit({ id: true, createdAt: true, updatedAt: true });
export type InsertTicketPanel = z.infer<typeof insertTicketPanelSchema>;
export type TicketPanel = typeof ticketPanelsTable.$inferSelect;
