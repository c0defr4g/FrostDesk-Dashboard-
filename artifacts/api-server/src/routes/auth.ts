import { Router } from "express";
import axios from "axios";
import type { Request, Response } from "express";
import { storage } from "../storage.js";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { paypalRequest, isPayPalConfigured } from "../lib/paypal.js";

const router = Router();

const DISCORD_API = "https://discord.com/api/v10";
const SCOPES = "identify guilds";

function getRedirectUri(_req: Request) {
  if (process.env.DISCORD_REDIRECT_URI) {
    return process.env.DISCORD_REDIRECT_URI;
  }
  const domain = process.env.REPLIT_DEV_DOMAIN
    ? `https://${process.env.REPLIT_DEV_DOMAIN}`
    : `https://${(process.env.REPLIT_DOMAINS ?? "").split(",")[0]}`;
  return `${domain}/api/auth/callback`;
}

function getFrontendUrl() {
  return (process.env.FRONTEND_URL ?? "").replace(/\/+$/, "");
}

router.get("/discord", (req: Request, res: Response) => {
  const params = new URLSearchParams({
    client_id: process.env.DISCORD_CLIENT_ID!,
    redirect_uri: getRedirectUri(req),
    response_type: "code",
    scope: SCOPES,
  });
  res.redirect(`https://discord.com/api/oauth2/authorize?${params}`);
});

router.get("/callback", async (req: Request, res: Response) => {
  const { code, error } = req.query as { code?: string; error?: string };

  if (error || !code) {
    return res.redirect(`${getFrontendUrl()}/?error=oauth_denied`);
  }

  try {
    const tokenRes = await axios.post(
      `${DISCORD_API}/oauth2/token`,
      new URLSearchParams({
        client_id: process.env.DISCORD_CLIENT_ID!,
        client_secret: process.env.DISCORD_CLIENT_SECRET!,
        grant_type: "authorization_code",
        code,
        redirect_uri: getRedirectUri(req),
      }),
      { headers: { "Content-Type": "application/x-www-form-urlencoded" } }
    );

    const { access_token, token_type } = tokenRes.data;

    const [userRes, guildsRes] = await Promise.all([
      axios.get(`${DISCORD_API}/users/@me`, {
        headers: { Authorization: `${token_type} ${access_token}` },
      }),
      axios.get(`${DISCORD_API}/users/@me/guilds`, {
        headers: { Authorization: `${token_type} ${access_token}` },
      }),
    ]);

    const user = userRes.data;
    const guilds = guildsRes.data;

    req.session!.user = {
      id: user.id,
      username: user.username,
      discriminator: user.discriminator ?? "0",
      avatar: user.avatar,
      avatarUrl: user.avatar
        ? `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.png`
        : `https://cdn.discordapp.com/embed/avatars/${parseInt(user.id) % 5}.png`,
    };
    req.session!.guilds = guilds;
    req.session!.accessToken = access_token;

    res.redirect(`${getFrontendUrl()}/servers`);
  } catch (err) {
    req.log?.error({ err }, "OAuth callback error");
    res.redirect(`${getFrontendUrl()}/?error=oauth_failed`);
  }
});

router.post("/logout", (req: Request, res: Response) => {
  req.session!.destroy(() => {
    res.json({ message: "Logged out" });
  });
});

router.get("/me", async (req: Request, res: Response) => {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Not authenticated" });
  }

  const sessionUser = req.session.user;

  // Fetch subscription info from DB
  let plan: "free" | "premium" = "free";
  let provider: "stripe" | "paypal" | null = null;
  let subscriptionStart: string | null = null;
  let nextBillingDate: string | null = null;
  let subscriptionStatus: string | null = null;

  try {
    const user = await storage.getUser(sessionUser.id);

    if (user?.cryptoPaymentId) {
      // Check crypto payment status
      const { cryptoPaymentsTable } = await import('@workspace/db');
      const { eq } = await import('drizzle-orm');
      const [cryptoPay] = await db.select().from(cryptoPaymentsTable)
        .where(eq(cryptoPaymentsTable.id, user.cryptoPaymentId));
      if (cryptoPay?.status === 'paid') {
        plan = 'premium';
        provider = 'crypto' as any;
        subscriptionStatus = 'active';
        subscriptionStart = cryptoPay.createdAt?.toISOString() ?? null;
      }
    } else if (user?.stripeSubscriptionId) {
      // Check Stripe subscription
      const result = await db.execute(
        sql`SELECT status, current_period_start, current_period_end, created
            FROM stripe.subscriptions
            WHERE id = ${user.stripeSubscriptionId}
            LIMIT 1`
      );
      const sub = result.rows[0] as any;
      if (sub && sub.status === "active") {
        plan = "premium";
        provider = "stripe";
        subscriptionStatus = sub.status;
        subscriptionStart = sub.created
          ? new Date(Number(sub.created) * 1000).toISOString()
          : null;
        nextBillingDate = sub.current_period_end
          ? new Date(Number(sub.current_period_end) * 1000).toISOString()
          : null;
      }
    } else if (user?.paypalSubscriptionId) {
      // Check PayPal subscription
      if (isPayPalConfigured()) {
        try {
          const sub = await paypalRequest(
            `/v1/billing/subscriptions/${user.paypalSubscriptionId}`
          );
          if (sub?.status === "ACTIVE") {
            plan = "premium";
            provider = "paypal";
            subscriptionStatus = sub.status;
            subscriptionStart = sub.start_time ?? null;
            nextBillingDate =
              sub.billing_info?.next_billing_time ?? null;
          }
        } catch {
          // PayPal unavailable, fallback — treat stored ID as premium
          plan = "premium";
          provider = "paypal";
          subscriptionStatus = "ACTIVE";
        }
      } else {
        plan = "premium";
        provider = "paypal";
        subscriptionStatus = "ACTIVE";
      }
    }
  } catch {
    // DB error — return base user without subscription info
  }

  // Check blacklist status
  let blacklisted       = false;
  let blacklistReason: string | null = null;
  let blacklistExpiresAt: string | null = null;

  try {
    const blRow = await db.execute(sql`
      SELECT blacklisted, blacklist_reason, blacklist_expires_at
      FROM users WHERE id = ${sessionUser.id}
    `);
    const bl = blRow.rows[0] as any;

    if (bl?.blacklisted) {
      const expiresAt: Date | null = bl.blacklist_expires_at ? new Date(bl.blacklist_expires_at) : null;
      if (expiresAt && expiresAt < new Date()) {
        // Expired — auto-lift the ban
        await db.execute(sql`
          UPDATE users SET blacklisted = false, blacklist_expires_at = NULL
          WHERE id = ${sessionUser.id}
        `);
      } else {
        blacklisted       = true;
        blacklistReason   = bl.blacklist_reason ?? null;
        blacklistExpiresAt = expiresAt ? expiresAt.toISOString() : null;
      }
    }
  } catch { /* non-fatal */ }

  res.json({
    ...sessionUser,
    discordId: sessionUser.id,
    plan,
    provider,
    subscriptionStatus,
    subscriptionStart,
    nextBillingDate,
    blacklisted,
    blacklistReason,
    blacklistExpiresAt,
  });
});

export default router;
