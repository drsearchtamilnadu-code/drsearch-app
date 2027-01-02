import { timingSafeEqual } from "node:crypto";
import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { config } from "../config.js";
import { query } from "../db.js";
import { requireAuth, requireRole } from "../auth/auth.js";
import { audit } from "../lib/audit.js";
import { newClientPrice, priceFor } from "../services/pricing.js";
import { HttpError } from "../lib/http.js";
import { refreshPlayPurchase, verifyPlayPurchase, type PlayApi } from "../services/playBilling.js";

const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 60 });

/** A client with a running plan (from either provider) can't start a second one. */
async function hasRunningPlan(clientId: string) {
  const { rowCount } = await query("SELECT 1 FROM subscriptions WHERE client_id=$1 AND status IN ('active','past_due')", [clientId]);
  return !!rowCount;
}

export function playBillingRouter(play: PlayApi) {
  const r = Router();

  /** The price for a new client. Public, because the sign-in screen shows it. */
  r.get("/pricing", async (_req, res) => { res.json(await newClientPrice()); });

  /** What the app needs to offer Google Play next to Razorpay. */
  r.get("/billing/options", requireAuth, async (req, res) => {
    const price = await priceFor(req.user!.clientId);
    // Google Play sells our plan once per Google Play account, so a second business has to use Razorpay.
    const used = await query(
      `SELECT 1 FROM subscriptions s JOIN client_members m ON m.client_id=s.client_id
       WHERE m.user_id=$1 AND s.client_id IS DISTINCT FROM $2 AND s.provider='google_play' AND s.status IN ('active','past_due','paused') LIMIT 1`, [req.user!.id, req.user!.clientId]);
    res.json({ googlePlay: { enabled: !!config.play.serviceAccountJson && !used.rowCount, productId: config.play.productId }, priceInr: price.monthlyPriceInr, introPriceInr: null, trialPriceInr: price.trialPriceInr, trialDays: price.trialDays });
  });

  /** Guard in front of the Razorpay checkout: no second plan when one is already running (e.g. bought through Google Play). */
  r.post("/pay/subscribe", requireAuth, async (req, _res, next) => {
    try {
      if (req.user?.clientId && await hasRunningPlan(req.user.clientId)) throw new HttpError(409, "Your plan is already running");
      next();
    } catch (e) { next(e); }
  });

  r.post("/billing/play/verify", limiter, requireAuth, requireRole("client"), async (req, res) => {
    const b = z.object({ productId: z.string().max(100), purchaseToken: z.string().min(10).max(4000) }).parse(req.body);
    const status = await verifyPlayPurchase(play, { id: req.user!.id, clientId: req.user!.clientId! }, b.productId, b.purchaseToken);
    await audit(req.user!.id, "play_purchase_verified", "client", req.user!.clientId!, { status });
    res.json({ active: ["active", "past_due"].includes(status), status });
  });

  /**
   * Google Play real-time developer notifications, pushed by Cloud Pub/Sub to
   * /webhooks/google-play?secret=<PLAY_RTDN_SECRET>. Google's state is re-read for every message.
   */
  r.post("/webhooks/google-play", async (req, res) => {
    const given = Buffer.from(String(req.query.secret ?? ""));
    const want = Buffer.from(config.play.rtdnSecret);
    if (!want.length || given.length !== want.length || !timingSafeEqual(given, want)) throw new HttpError(401, "Unauthorized");
    const data = req.body?.message?.data;
    const msg = typeof data === "string" ? JSON.parse(Buffer.from(data, "base64").toString("utf8")) : null;
    const token = msg?.subscriptionNotification?.purchaseToken;
    if (msg?.packageName === config.play.packageName && typeof token === "string") await refreshPlayPurchase(play, token);
    res.json({ ok: true });
  });

  return r;
}
