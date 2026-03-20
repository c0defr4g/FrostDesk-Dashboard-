import { Router } from "express";
import axios from "axios";
import type { Request, Response } from "express";

const router = Router();

const DISCORD_API = "https://discord.com/api/v10";
const SCOPES = "identify guilds";

function getRedirectUri(req: Request) {
  const domain = process.env.REPLIT_DEV_DOMAIN
    ? `https://${process.env.REPLIT_DEV_DOMAIN}`
    : `https://${(process.env.REPLIT_DOMAINS ?? "").split(",")[0]}`;
  return `${domain}/api/auth/callback`;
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
    return res.redirect("/?error=oauth_denied");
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

    res.redirect("/servers");
  } catch (err) {
    req.log?.error({ err }, "OAuth callback error");
    res.redirect("/?error=oauth_failed");
  }
});

router.post("/logout", (req: Request, res: Response) => {
  req.session!.destroy(() => {
    res.json({ message: "Logged out" });
  });
});

router.get("/me", (req: Request, res: Response) => {
  if (!req.session?.user) {
    return res.status(401).json({ error: "Not authenticated" });
  }
  res.json(req.session.user);
});

export default router;
