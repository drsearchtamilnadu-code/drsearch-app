import { api, isDemo } from "./api";
import { playSubscribe, razorpayCheckout } from "./payNative";
import { priceLine, type Price } from "./price";
import { palette } from "./theme";

export type PayResult = "active" | "confirming" | "cancelled";
export const PLAN_CODE = "starter";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Polls our server until Razorpay or Google reports the plan as running. Never trusts the device alone. */
export async function waitForActive(tries = 10): Promise<PayResult> {
  for (let i = 0; i < tries; i++) {
    const s = await api<{ subscription: { status: string } | null; confirming: boolean }>("/pay/status").catch(() => null);
    if (s?.subscription && ["active", "past_due"].includes(s.subscription.status)) return "active";
    await wait(2500);
  }
  return "confirming";
}

/** Razorpay: our server creates the subscription, native Checkout collects UPI / card / netbanking, the server verifies. */
export async function payWithRazorpay(phone?: string | null, price?: Price | null): Promise<PayResult> {
  if (isDemo()) { await api("/demo/pay", { method: "POST" }); return "active"; }
  const s = await api<{ keyId: string; subscriptionId: string; name: string; email: string }>("/pay/subscribe", { method: "POST", body: { plan: PLAN_CODE, cycle: "monthly", trialDays: price?.trial?.days ?? null } });
  const r = await razorpayCheckout({
    key: s.keyId, subscription_id: s.subscriptionId, name: "DR.SEARCH AI", description: price ? `DR.SEARCH AI: ${priceLine(price)}` : "DR.SEARCH AI monthly plan",
    prefill: { name: s.name, email: s.email, contact: phone ?? "" }, theme: { color: palette.royal },
  });
  if (!r) return "cancelled";
  const v = await api<{ active: boolean }>("/pay/verify", { method: "POST", body: r });
  return v.active ? "active" : waitForActive();
}

/** Google Play: Play takes the payment, our server checks the token with Google and acknowledges it. */
export async function payWithGooglePlay(productId: string, accountId: string): Promise<PayResult> {
  if (isDemo()) { await api("/demo/pay", { method: "POST" }); return "active"; }
  const p = await playSubscribe(productId, accountId);
  if (!p) return "cancelled";
  const v = await api<{ active: boolean }>("/billing/play/verify", { method: "POST", body: { productId: p.productId, purchaseToken: p.purchaseToken } });
  await p.finish().catch(() => {});
  return v.active ? "active" : waitForActive();
}
