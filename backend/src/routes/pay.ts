import path from "node:path";
import { fileURLToPath } from "node:url";
import express, { Router } from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { config } from "../config.js";
import { query } from "../db.js";
import { requireAuth, requireRole } from "../auth/auth.js";
import { audit } from "../lib/audit.js";
import { HttpError } from "../lib/http.js";
import { cancelSubscription, currentSubscription, paymentHistory, recordPayment, refreshOpenCheckouts, startSubscription, syncSubscription } from "../services/billing.js";
import { checkoutSignatureValid, paymentsEnabled, paymentsMode, razorpay, webhookSignatureValid } from "../services/razorpay.js";

const publicDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "public");

/**
 * Razorpay webhook. Mounted before the JSON parser because the signature covers the exact bytes sent.
 * A non-2xx answer makes Razorpay retry, so temporary failures fix themselves.
 */
export const razorpayWebhookRouter = Router();
razorpayWebhookRouter.post("/webhooks/razorpay", express.raw({ type: () => true, limit: "500kb" }), async (req, res) => {
  if (!config.razorpay.webhookSecret) throw new HttpError(503, "Webhook secret is not set");
  const raw = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
  if (!webhookSignatureValid(raw, req.get("x-razorpay-signature") ?? "")) throw new HttpError(400, "Invalid signature");
  const event = JSON.parse(raw.toString("utf8"));
  const id: unknown = event?.payload?.subscription?.entity?.id;
  if (typeof id === "string") {
    const known = await query("SELECT client_id FROM subscriptions WHERE razorpay_subscription_id=$1", [id]);
    if (known.rows[0]) {
      const payment = event.payload.payment?.entity;
      if (["subscription.charged", "subscription.authenticated"].includes(event.event) && payment) await recordPayment(id, payment);
      const s = await syncSubscription(id);
      await audit(null, "razorpay_webhook", "client", known.rows[0].client_id, { event: event.event, subscription: id, status: s.status });
    }
  }
  res.json({ ok: true });
});

/**
 * The web payment page. It is separate from the Android app on purpose: Google Play does not allow
 * the app to lead people to another way of paying, so nothing in the app or its policy pages links here.
 */
export const payRouter = Router();

const pageHeaders = helmet({
  contentSecurityPolicy: { directives: {
    "default-src": ["'self'"],
    "script-src": ["'self'", "https://checkout.razorpay.com"],
    "connect-src": ["'self'", "https://*.razorpay.com"],
    "frame-src": ["https://*.razorpay.com"],
    "img-src": ["'self'", "data:", "https://*.razorpay.com"],
    "form-action": ["'self'", "https://*.razorpay.com"],
  } },
  crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" }, // bank pages open in a popup
  referrerPolicy: { policy: "strict-origin-when-cross-origin" }, // Razorpay checks the site against the registered website
});
payRouter.get("/pay", pageHeaders, (_req, res) => res.sendFile("pay.html", { root: publicDir }));
payRouter.get("/pay/pay.js", (_req, res) => res.sendFile("pay.js", { root: publicDir }));

/** Web page where the admin adds clients. The data itself comes from the /admin and /clients routes, which check the role. */
payRouter.get("/staff", (_req, res) => res.sendFile("staff.html", { root: publicDir }));
payRouter.get("/staff/staff.js", (_req, res) => res.sendFile("staff.js", { root: publicDir }));

const clientOnly = [requireAuth, requireRole("client")];
const limiter = rateLimit({ windowMs: 15 * 60_000, limit: 60 });

payRouter.get("/pay/status", limiter, ...clientOnly, async (req, res) => {
  const cid = req.user!.clientId!;
  const enabled = paymentsEnabled();
  const { confirming } = enabled ? await refreshOpenCheckouts(cid) : { confirming: false };
  const business = (await query("SELECT business_name FROM clients WHERE id=$1", [cid])).rows[0].business_name;
  res.json({ enabled, business, mode: paymentsMode(), confirming, subscription: await currentSubscription(cid), payments: await paymentHistory(cid) });
});

payRouter.post("/pay/subscribe", limiter, ...clientOnly, async (req, res) => {
  const b = z.object({ plan: z.string().max(40), cycle: z.enum(["monthly", "annual"]), trialDays: z.number().int().positive().nullish() }).parse(req.body);
  if (!paymentsEnabled()) throw new HttpError(503, "Online payment is not set up yet");
  const subscriptionId = await startSubscription(req.user!.clientId!, b.plan, b.cycle, b.trialDays ?? null);
  await audit(req.user!.id, "subscription_checkout_started", "client", req.user!.clientId!, { ...b, subscription: subscriptionId });
  const { rows } = await query("SELECT full_name, email FROM users WHERE id=$1", [req.user!.id]);
  res.json({ keyId: config.razorpay.keyId, subscriptionId, name: rows[0].full_name, email: rows[0].email });
});

/** Called when Checkout reports success. The browser's word is never enough: signature first, then Razorpay's own state. */
payRouter.post("/pay/verify", limiter, ...clientOnly, async (req, res) => {
  const b = z.object({
    razorpay_payment_id: z.string().max(100), razorpay_subscription_id: z.string().max(100), razorpay_signature: z.string().max(200),
  }).parse(req.body);
  const { rows } = await query("SELECT razorpay_subscription_id AS id FROM subscriptions WHERE razorpay_subscription_id=$1 AND client_id IN (SELECT client_id FROM client_members WHERE user_id=$2)",
    [b.razorpay_subscription_id, req.user!.id]);
  if (!rows[0]) throw new HttpError(404, "Not found");
  if (!checkoutSignatureValid(b.razorpay_payment_id, rows[0].id, b.razorpay_signature)) throw new HttpError(400, "Payment could not be verified");
  await recordPayment(rows[0].id, await razorpay.getPayment(b.razorpay_payment_id));
  const s = await syncSubscription(rows[0].id);
  res.json({ active: s.ourStatus === "active" });
});

payRouter.post("/pay/cancel", limiter, ...clientOnly, async (req, res) => {
  await cancelSubscription(req.user!.clientId!);
  await audit(req.user!.id, "subscription_cancelled", "client", req.user!.clientId!);
  res.json({ ok: true });
});
