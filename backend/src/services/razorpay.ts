import { createHmac, timingSafeEqual } from "node:crypto";
import { config } from "../config.js";
import { HttpError } from "../lib/http.js";

const API = "https://api.razorpay.com/v1";

/** Only the fields we use. Times are Unix seconds. */
export interface RzpSubscription { id: string; status: string; current_end: number | null }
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
  createSubscription: (planId: string, totalCount: number, expireBy: number, notes: Record<string, string>) =>
    call<RzpSubscription>("POST", "/subscriptions", { plan_id: planId, total_count: totalCount, expire_by: expireBy, customer_notify: true, notes }),
  getSubscription: (id: string) => call<RzpSubscription>("GET", `/subscriptions/${encodeURIComponent(id)}`),
  cancelSubscription: (id: string, atCycleEnd: boolean) =>
    call<RzpSubscription>("POST", `/subscriptions/${encodeURIComponent(id)}/cancel`, { cancel_at_cycle_end: atCycleEnd }),
  getPayment: (id: string) => call<RzpPayment>("GET", `/payments/${encodeURIComponent(id)}`),
};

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
