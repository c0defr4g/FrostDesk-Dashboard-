# FrostDesk — Discord Ticket Bot + Dashboard

## Overview

FrostDesk is a full-stack Discord ticket management system. It includes a Discord bot with a complete ticket workflow and a modern web dashboard for configuration.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Discord bot**: discord.js v14
- **Frontend**: React + Vite + Tailwind CSS + shadcn/ui + wouter
- **Auth**: Discord OAuth2 (session-based)

## Architecture

```text
artifacts/
  api-server/       — Express API + Discord bot (started together)
    src/
      app.ts          — Express app (sessions, CORS, routes)
      index.ts        — Entry point, starts bot + server
      routes/         — auth, guilds, panels, tickets, transcripts, stripe
      middlewares/    — requireAuth
      lib/
        discord-bot.ts  — Full Discord bot (commands, buttons, ticket logic)
        transcript.ts   — HTML transcript generation
        logger.ts       — Pino logger
  dashboard/        — React + Vite web dashboard
    src/
      pages/          — Landing, Servers, ServerDashboard, ServerPanels, ServerSettings, ServerTickets, ServerTranscripts, Subscription
      components/     — layout (Navbar, AppSidebar, ServerLayout), shadcn/ui
lib/
  api-spec/         — OpenAPI 3.1 spec
  api-client-react/ — Generated React Query hooks
  api-zod/          — Generated Zod schemas
  db/               — Drizzle ORM schema + connection
    schema/
      guilds.ts       — guild_settings + users (with stripeCustomerId/stripeSubscriptionId)
      panels.ts       — ticket_panels table
      tickets.ts      — tickets table
      transcripts.ts  — transcripts table
```

## Required Secrets

| Secret | Description |
|--------|-------------|
| `DISCORD_BOT_TOKEN` | Bot token from Discord Developer Portal |
| `DISCORD_CLIENT_ID` | Application/Client ID |
| `DISCORD_CLIENT_SECRET` | OAuth2 client secret |
| `DATABASE_URL` | Auto-provided by Replit |
| `SESSION_SECRET` | Auto-provided by Replit |

## Discord Developer Portal Setup

1. Go to https://discord.com/developers/applications
2. Create an application
3. Under **Bot** → copy token → `DISCORD_BOT_TOKEN`
4. Under **General Information** → copy Application ID → `DISCORD_CLIENT_ID`
5. Under **OAuth2** → copy secret → `DISCORD_CLIENT_SECRET`
6. Under **OAuth2** → Redirects → Add: `https://<your-domain>/api/auth/callback`
7. Under **Bot** → Enable: Server Members Intent, Message Content Intent
8. Invite bot with scopes: `bot`, `applications.commands`
9. Bot permissions: Administrator (or at minimum: Manage Channels, Read/Send Messages, Embed Links, Attach Files, Manage Roles)

## Discord Bot Features

- **Slash Commands**: `/ticket close|reopen|claim|unclaim|delete|add|remove|rename|transcript`
- **Admin Command**: `/panel <name>` — sends a panel embed to the current channel
- **Button Interactions**: Open Ticket, Close, Re-open, Delete, Claim buttons on embeds
- **Ticket Panels**: Fully customizable embeds with buttons (from dashboard)
- **Transcripts**: Auto-generated HTML transcripts saved to DB + sent to transcript channel
- **Logs**: All actions logged to configurable log channel using embeds
- **Permission System**: Staff roles, admin roles, configurable user-close permission

## Dashboard Features

- Discord OAuth2 login
- Server list (only servers where user has Admin AND bot is present)
- Per-server: Stats overview, Panels CRUD, Tickets view, Transcripts view, Settings config
- Panel editor: full embed customization (title, description, color, image, thumbnail, footer, button style)
- Settings: log channel, transcript channel, staff/admin roles, max tickets, ticket naming, welcome message
- **Subscription page**: Free vs Premium ($5/mo) plan cards with Stripe Checkout + Customer Portal

## Stripe Integration

- Replit-managed Stripe Sandbox connection (connector: `ccfg_stripe_01K611P4YQR0SZM11XFRQJC44Y`)
- `stripe-replit-sync` handles schema migration, webhook setup, and backfill on startup
- `stripe` schema created automatically in PostgreSQL (do NOT create tables in it manually)
- Products created via `scripts/src/seed-products.ts` (run: `pnpm --filter @workspace/scripts exec tsx src/seed-products.ts`)
- Key files: `api-server/src/stripeClient.ts`, `webhookHandlers.ts`, `storage.ts`, `stripeService.ts`, `routes/stripe.ts`
- Webhook route registered BEFORE `express.json()` in `app.ts` (critical!)

## Running

```bash
# Both services start automatically via Replit workflows
# API server: pnpm --filter @workspace/api-server run dev
# Dashboard: pnpm --filter @workspace/dashboard run dev

# To push DB schema changes:
pnpm --filter @workspace/db run push

# To run codegen after API spec changes:
pnpm --filter @workspace/api-spec run codegen
```

## Common Pitfalls

- Bot must be in the server for it to appear in the dashboard
- User must have Administrator permission in the server
- OAuth2 redirect URI must exactly match what's set in Discord Developer Portal
- Discord bot intents (Server Members, Message Content) must be enabled in the Developer Portal
