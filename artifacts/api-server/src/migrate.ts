import { pool } from "@workspace/db";
import { logger } from "./lib/logger.js";

export async function runMigrations(): Promise<void> {
  const client = await pool.connect();
  try {
    logger.info("Running database migrations...");
    await client.query(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY,
        email TEXT,
        stripe_customer_id TEXT,
        stripe_subscription_id TEXT,
        paypal_subscription_id TEXT,
        crypto_payment_id TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS guild_settings (
        guild_id TEXT PRIMARY KEY,
        log_channel_id TEXT,
        transcript_channel_id TEXT,
        staff_role_ids TEXT[] NOT NULL DEFAULT '{}',
        admin_role_ids TEXT[] NOT NULL DEFAULT '{}',
        max_open_tickets INTEGER NOT NULL DEFAULT 1,
        allow_user_close BOOLEAN NOT NULL DEFAULT true,
        ticket_name_format TEXT NOT NULL DEFAULT 'ticket-{number}',
        welcome_message TEXT NOT NULL DEFAULT 'Welcome to your ticket! Support staff will be with you shortly.',
        closed_category_id TEXT,
        button_styles JSONB,
        embed_color TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS crypto_payments (
        id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id TEXT NOT NULL,
        plan_id TEXT,
        coin TEXT NOT NULL,
        amount_usd NUMERIC NOT NULL,
        amount_crypto TEXT NOT NULL,
        address TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        tx_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        expires_at TIMESTAMPTZ NOT NULL
      );

      CREATE TABLE IF NOT EXISTS coupon_codes (
        code TEXT PRIMARY KEY,
        description TEXT,
        max_uses INTEGER,
        used_count INTEGER NOT NULL DEFAULT 0,
        expires_at TIMESTAMPTZ,
        active BOOLEAN NOT NULL DEFAULT true,
        discount_percent INTEGER NOT NULL DEFAULT 100,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS coupon_redemptions (
        id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
        code TEXT NOT NULL,
        user_id TEXT NOT NULL,
        redeemed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ticket_panels (
        id SERIAL PRIMARY KEY,
        guild_id TEXT NOT NULL,
        name TEXT NOT NULL,
        embed_title TEXT NOT NULL DEFAULT 'Open a Ticket',
        embed_description TEXT NOT NULL DEFAULT 'Click the button below to open a ticket.',
        embed_color TEXT NOT NULL DEFAULT '#5865F2',
        embed_image_url TEXT,
        embed_thumbnail_url TEXT,
        footer_text TEXT,
        button_configs JSONB DEFAULT '[]',
        button_text TEXT NOT NULL DEFAULT 'Open Ticket',
        button_style TEXT NOT NULL DEFAULT 'primary',
        enabled_categories TEXT[] NOT NULL DEFAULT '{}',
        category_id TEXT,
        staff_role_ids TEXT[] NOT NULL DEFAULT '{}',
        allow_user_delete BOOLEAN NOT NULL DEFAULT false,
        claim_enabled BOOLEAN NOT NULL DEFAULT false,
        welcome_message TEXT,
        ticket_count INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS tickets (
        id SERIAL PRIMARY KEY,
        guild_id TEXT NOT NULL,
        channel_id TEXT NOT NULL UNIQUE,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        panel_id INTEGER,
        panel_name TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        ticket_number INTEGER NOT NULL,
        claimed_by TEXT,
        claimed_by_username TEXT,
        closed_by TEXT,
        closed_reason TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        closed_at TIMESTAMPTZ
      );

      CREATE TABLE IF NOT EXISTS transcripts (
        id SERIAL PRIMARY KEY,
        guild_id TEXT NOT NULL,
        ticket_id INTEGER NOT NULL,
        ticket_number INTEGER NOT NULL,
        user_id TEXT NOT NULL,
        username TEXT NOT NULL,
        panel_name TEXT,
        message_count INTEGER NOT NULL DEFAULT 0,
        html_content TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS ticket_logs (
        id SERIAL PRIMARY KEY,
        guild_id TEXT NOT NULL,
        ticket_id INTEGER NOT NULL,
        ticket_number INTEGER NOT NULL,
        action TEXT NOT NULL,
        actor_id TEXT NOT NULL,
        actor_username TEXT NOT NULL,
        note TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS panel_settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS "session" (
        "sid" VARCHAR NOT NULL COLLATE "default",
        "sess" JSON NOT NULL,
        "expire" TIMESTAMP(6) NOT NULL,
        CONSTRAINT "session_pkey" PRIMARY KEY ("sid") NOT DEFERRABLE INITIALLY IMMEDIATE
      );
      CREATE INDEX IF NOT EXISTS "IDX_session_expire" ON "session" ("expire");

      CREATE TABLE IF NOT EXISTS site_visits (
        date DATE PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0
      );

      ALTER TABLE users ADD COLUMN IF NOT EXISTS blacklisted BOOLEAN NOT NULL DEFAULT false;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS blacklist_reason TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS blacklist_expires_at TIMESTAMPTZ;
    `);
    logger.info("Database migrations complete");
  } catch (err) {
    logger.error({ err }, "Migration failed");
    throw err;
  } finally {
    client.release();
  }
}
