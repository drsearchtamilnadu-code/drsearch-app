import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../config.js";
import { HttpError } from "../lib/http.js";

const API = "https://api.razorpay.com/v1";

/** Only the fields we use. Times are Unix seconds. */
export interface RzpSubscription { id: string; status: string; current_end: number | null }
/** Trial offer: amount taken at checkout, and the Unix time of the first normal payment. */
export interface Intro { amountInr: number; days: number; startAt: number }
export interface RzpPayment { id: string; amount: number; currency: string; status: string; method?: string; created_at: number }

export class RazorpayError extends HttpError {
  constructor(public upstreamStatus: number, message: string) { super(502, message); }
}

/** Payments open only when the webhook secret is set too: without it, renewals and failures would go unnoticed. */
export const paymentsEnabled = () => !!(config.razorpay.keyId && config.razorpay.keySecret && config.razorpay.webhookSecret);

export function paymentsMode(): "test" | "live" | null {
  if (!config.razorpay.keyId) return null;
  return config.razorpay.keyId.startsWith("rzp_live_") ? "live" : "test";
}

async function call<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const { keyId, keySecret } = config.razorpay;
  if (!keyId || !keySecret) throw new HttpError(503, "Online payment is not set up yet");
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString("base64")}`, "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    console.error("razorpay unreachable", method, path, e);
    throw new RazorpayError(0, "Could not reach Razorpay. Please try again.");
  }
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error("razorpay error", method, path, res.status, data?.error?.code, data?.error?.description);
    throw new RazorpayError(res.status, "Razorpay could not complete this request. Please try again in a minute.");
  }
  return data as T;
}

export const razorpay = {
  createPlan: (name: string, cycle: "monthly" | "annual", amountInr: number) =>
    call<{ id: string }>("POST", "/plans", {
      period: cycle === "monthly" ? "monthly" : "yearly", interval: 1,
      item: { name, amount: amountInr * 100, currency: "INR" },
    }),
  createSubscription: (planId: string, totalCount: number, expireBy: number, notes: Record<string, string>, intro?: Intro | null) =>
    call<RzpSubscription>("POST", "/subscriptions", { plan_id: planId, total_count: totalCount, expire_by: expireBy, customer_notify: true, notes,
      ...(intro ? { start_at: intro.startAt, addons: [{ item: { name: `${intro.days}-day trial`, amount: intro.amountInr * 100, currency: "INR" } }] } : {}),
    }),
  getSubscription: (id: string) => call<RzpSubscription>("GET", `/subscriptions/${encodeURIComponent(id)}`),
  cancelSubscription: (id: string, atCycleEnd: boolean) =>
    call<RzpSubscription>("POST", `/subscriptions/${encodeURIComponent(id)}/cancel`, { cancel_at_cycle_end: atCycleEnd }),
  /** Invoices of one subscription. The first-month amount and every renewal each have one, with the payment that settled it. */
  subscriptionInvoices: (id: string) =>
    call<{ items: { payment_id: string | null; status: string }[] }>("GET", `/invoices?subscription_id=${encodeURIComponent(id)}`),
  getPayment: (id: string) => call<RzpPayment>("GET", `/payments/${encodeURIComponent(id)}`),
};

let keyCheck: { at: number; result: Promise<"ok" | "rejected" | "unreachable"> } | null = null;
const KEY_CHECK_MS = 60_000;

/**
 * Setup status for /health/payments: which settings exist, and whether Razorpay accepts the key pair.
 * It never contains a key or secret. The check with Razorpay runs at most once a minute.
 */
export async function paymentsHealth() {
  const { keyId, keySecret, webhookSecret } = config.razorpay;
  const base = { mode: paymentsMode(), keyId: !!keyId, keySecret: !!keySecret, webhookSecret: !!webhookSecret, enabled: paymentsEnabled() };
  if (!keyId || !keySecret) return { ...base, razorpay: "not_configured" };
  if (!keyCheck || Date.now() - keyCheck.at > KEY_CHECK_MS) {
    keyCheck = { at: Date.now(), result: call("GET", "/plans?count=1").then(() => "ok" as const, (e) =>
      e instanceof RazorpayError && (e.upstreamStatus === 401 || e.upstreamStatus === 403) ? "rejected" as const : "unreachable" as const) };
  }
  return { ...base, razorpay: await keyCheck.result };
}

function hmacMatches(message: string | Buffer, secret: string, signature: string): boolean {
  if (!secret) return false;
  const want = Buffer.from(createHmac("sha256", secret).update(message).digest("hex"));
  const got = Buffer.from(signature);
  return want.length === got.length && timingSafeEqual(want, got);
}

export const checkoutSignatureValid = (paymentId: string, subscriptionId: string, signature: string) =>
  hmacMatches(`${paymentId}|${subscriptionId}`, config.razorpay.keySecret, signature);

export const webhookSignatureValid = (rawBody: Buffer, signature: string) =>
  hmacMatches(rawBody, config.razorpay.webhookSecret, signature);
