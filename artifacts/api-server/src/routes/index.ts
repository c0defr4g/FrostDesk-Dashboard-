import { Router } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import guildsRouter from "./guilds.js";
import panelsRouter from "./panels.js";
import ticketsRouter from "./tickets.js";
import transcriptsRouter from "./transcripts.js";

const router = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/guilds", guildsRouter);
router.use("/guilds/:guildId/panels", panelsRouter);
router.use("/guilds/:guildId/tickets", ticketsRouter);
router.use("/guilds/:guildId/transcripts", transcriptsRouter);

export default router;
