import { pgTable, text, integer, boolean, timestamp, json } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id:                    text("id").primaryKey(),
  email:                 text("email"),
  stripeCustomerId:      text("stripe_customer_id"),
  stripeSubscriptionId:  text("stripe_subscription_id"),
  paypalSubscriptionId:  text("paypal_subscription_id"),
  createdAt:             timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export interface ButtonStyleCfg { emoji?: string; style?: string; label?: string; message?: string; embedColor?: string; }
export interface ButtonStylesMap {
  close?:   ButtonStyleCfg;
  confirm?: ButtonStyleCfg;
  cancel?:  ButtonStyleCfg;
  reopen?:  ButtonStyleCfg;
  delete?:  ButtonStyleCfg;
  claim?:   ButtonStyleCfg;
  unclaim?: ButtonStyleCfg;
}

export const guildSettingsTable = pgTable("guild_settings", {
  guildId: text("guild_id").primaryKey(),
  logChannelId: text("log_channel_id"),
  transcriptChannelId: text("transcript_channel_id"),
  staffRoleIds: text("staff_role_ids").array().notNull().default([]),
  adminRoleIds: text("admin_role_ids").array().notNull().default([]),
  maxOpenTickets: integer("max_open_tickets").notNull().default(1),
  allowUserClose: boolean("allow_user_close").notNull().default(true),
  ticketNameFormat: text("ticket_name_format").notNull().default("ticket-{number}"),
  welcomeMessage: text("welcome_message").notNull().default("Welcome to your ticket! Support staff will be with you shortly."),
  closedCategoryId: text("closed_category_id"),
  buttonStyles: json("button_styles").$type<ButtonStylesMap>(),
  embedColor: text("embed_color"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow().$onUpdate(() => new Date()),
});

export const insertGuildSettingsSchema = createInsertSchema(guildSettingsTable);
export type InsertGuildSettings = z.infer<typeof insertGuildSettingsSchema>;
export type GuildSettings = typeof guildSettingsTable.$inferSelect;
