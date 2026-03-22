import { Router } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import guildsRouter from "./guilds.js";
import panelsRouter from "./panels.js";
import ticketsRouter from "./tickets.js";
import transcriptsRouter from "./transcripts.js";
import stripeRouter from "./stripe.js";
import paypalRouter from "./paypal.js";
import cryptoRouter from "./crypto.js";
import adminRouter from "./admin.js";
import couponsRouter from "./coupons.js";

const router = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/guilds", guildsRouter);
router.use("/guilds/:guildId/panels", panelsRouter);
router.use("/guilds/:guildId/tickets", ticketsRouter);
router.use("/guilds/:guildId/transcripts", transcriptsRouter);
router.use("/stripe", stripeRouter);
router.use("/paypal", paypalRouter);
router.use("/crypto", cryptoRouter);
router.use("/admin", adminRouter);
router.use("/coupons", couponsRouter);

export default router;
