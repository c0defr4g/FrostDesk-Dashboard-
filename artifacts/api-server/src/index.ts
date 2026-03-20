import app from "./app.js";
import { logger } from "./lib/logger.js";
import { startBot } from "./lib/discord-bot.js";

const rawPort = process.env["PORT"];

if (!rawPort) {
  throw new Error("PORT environment variable is required but was not provided.");
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// Start Discord bot
startBot().catch((err) => {
  logger.error({ err }, "Failed to start Discord bot");
});

app.listen(port, () => {
  logger.info({ port }, "FrostDesk API server listening");
});
