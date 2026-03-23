import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import cookieParser from "cookie-parser";
import router from "./routes/index.js";
import { logger } from "./lib/logger.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { WebhookHandlers } from "./webhookHandlers.js";

const PgSession = connectPgSimple(session);

declare module "express-session" {
  interface SessionData {
    user: {
      id: string;
      username: string;
      discriminator: string;
      avatar: string | null;
      avatarUrl: string;
    };
    guilds: Array<{
      id: string;
      name: string;
      icon: string | null;
      permissions: string;
    }>;
    accessToken: string;
  }
}

const app: Express = express();

// CRITICAL: Stripe webhook BEFORE express.json() — needs raw Buffer body
app.post(
  '/api/stripe/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    const signature = req.headers['stripe-signature'];
    if (!signature) return res.status(400).json({ error: 'Missing stripe-signature' });
    try {
      const sig = Array.isArray(signature) ? signature[0] : signature;
      await WebhookHandlers.processWebhook(req.body as Buffer, sig);
      res.status(200).json({ received: true });
    } catch (error: any) {
      logger.error({ err: error }, 'Stripe webhook error');
      res.status(400).json({ error: 'Webhook processing error' });
    }
  }
);

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  })
);

app.use(
  cors({
    origin: true,
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
  session({
    store: new PgSession({
      conString: process.env.DATABASE_URL,
      tableName: "session",
      createTableIfMissing: true,
      pruneSessionInterval: 60 * 60, // prune expired sessions every hour
    }),
    secret: process.env.SESSION_SECRET ?? "frostdesk-secret-change-in-prod",
    resave: false,
    saveUninitialized: false,
    cookie: {
      secure: process.env.NODE_ENV === "production",
      httpOnly: true,
      maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
    },
  })
);

// ── POST /api/track-visit — unauthenticated visit counter ─────────────────────
app.post('/api/track-visit', async (_req, res) => {
  try {
    await db.execute(sql`
      INSERT INTO site_visits (date, count) VALUES (CURRENT_DATE, 1)
      ON CONFLICT (date) DO UPDATE SET count = site_visits.count + 1
    `);
    res.json({ ok: true });
  } catch { res.json({ ok: false }); }
});

app.use("/api", router);

export default app;
