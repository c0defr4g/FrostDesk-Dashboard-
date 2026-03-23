import app from "./app.js";
import { logger } from "./lib/logger.js";
import { startBot } from "./lib/discord-bot.js";
import { startCryptoPoller } from "./cryptoPoller.js";
import { runMigrations } from "./migrate.js";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const isReplit = Boolean(process.env.REPLIT_CONNECTORS_HOSTNAME || process.env.REPL_ID);

async function initStripe() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    logger.warn("DATABASE_URL not set — skipping Stripe init");
    return;
  }
  if (!isReplit) {
    logger.info("Not running on Replit — skipping Stripe/webhook init");
    return;
  }
  try {
    logger.info("Initializing Stripe schema...");
    const { runMigrations } = await import("stripe-replit-sync");
    await runMigrations({ databaseUrl, schema: "stripe" });
    logger.info("Stripe schema ready");

    const { getStripeSync } = await import("./stripeClient.js");
    const stripeSync = await getStripeSync();

    const webhookBaseUrl = `https://${process.env.REPLIT_DOMAINS?.split(",")[0]}`;
    await stripeSync.findOrCreateManagedWebhook(`${webhookBaseUrl}/api/stripe/webhook`);
    logger.info("Stripe webhook configured");

    stripeSync.syncBackfill()
      .then(() => logger.info("Stripe data synced"))
      .catch((err: any) => logger.error({ err }, "Stripe backfill error"));
  } catch (err) {
    logger.error({ err }, "Failed to initialize Stripe (non-fatal)");
  }
}

async function main() {
  await runMigrations();

  startBot().catch((err) => {
    logger.error({ err }, "Failed to start Discord bot");
  });

  await initStripe();

  app.listen(port, () => {
    logger.info({ port }, "FrostDesk API server listening");
  });

  startCryptoPoller(60_000);
}

main().catch((err) => {
  logger.error({ err }, "Failed to start server");
  process.exit(1);
});
