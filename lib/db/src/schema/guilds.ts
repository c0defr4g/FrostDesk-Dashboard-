import { pgTable, text, integer, boolean, timestamp, json, numeric } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const usersTable = pgTable("users", {
  id:                    text("id").primaryKey(),
  email:                 text("email"),
  stripeCustomerId:      text("stripe_customer_id"),
  stripeSubscriptionId:  text("stripe_subscription_id"),
  paypalSubscriptionId:  text("paypal_subscription_id"),
  cryptoPaymentId:       text("crypto_payment_id"),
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

export const cryptoPaymentsTable = pgTable("crypto_payments", {
  id:            text("id").primaryKey().default(sql`gen_random_uuid()`),
  userId:        text("user_id").notNull(),
  planId:        text("plan_id"),
  coin:          text("coin").notNull(),          // btc | ltc | usdt
  amountUsd:     numeric("amount_usd").notNull(),
  amountCrypto:  text("amount_crypto").notNull(),
  address:       text("address").notNull(),
  status:        text("status").notNull().default("pending"), // pending | paid | expired
  txHash:        text("tx_hash"),
  createdAt:     timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  expiresAt:     timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const couponCodesTable = pgTable("coupon_codes", {
  code:        text("code").primaryKey(),
  description: text("description"),
  maxUses:     integer("max_uses"),
  usedCount:   integer("used_count").notNull().default(0),
  expiresAt:   timestamp("expires_at", { withTimezone: true }),
  active:      boolean("active").notNull().default(true),
  createdAt:   timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const couponRedemptionsTable = pgTable("coupon_redemptions", {
  id:         text("id").primaryKey().default(sql`gen_random_uuid()`),
  code:       text("code").notNull(),
  userId:     text("user_id").notNull(),
  redeemedAt: timestamp("redeemed_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertGuildSettingsSchema = createInsertSchema(guildSettingsTable);
export type InsertGuildSettings = z.infer<typeof insertGuildSettingsSchema>;
export type GuildSettings = typeof guildSettingsTable.$inferSelect;
