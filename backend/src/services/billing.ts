import { pool, query } from "../db.js";
import { HttpError } from "../lib/http.js";
import { canHaveIntro } from "./pricing.js";
import { paymentsMode, razorpay, RazorpayError, type RzpPayment, type RzpSubscription } from "./razorpay.js";

export type Cycle = "monthly" | "annual";

/** Razorpay allows charging a subscription for up to 10 years. */
const TOTAL_COUNT: Record<Cycle, number> = { monthly: 120, annual: 10 };
const CHECKOUT_VALID_SECONDS = 24 * 3600;
/** The trial's end is fixed when the checkout is made, so that checkout must be paid soon. */
const TRIAL_CHECKOUT_VALID_SECONDS = 3600;

/** Razorpay subscription state -> our status. "authenticated" is not active yet: the first charge is still to come. */
const STATUS: Record<string, string> = {
  created: "pending_payment", authenticated: "pending_payment", active: "active", pending: "past_due", halted: "past_due",
  paused: "paused", cancelled: "cancelled", completed: "expired", expired: "expired",
};
const FINISHED = ["cancelled", "completed", "expired"];

/**
 * The plan to show for a client: a running one first, otherwise the most recent that was ever paid for.
 * Unfinished checkouts are left out, and test-mode plans disappear once live keys are in use.
 */
export async function currentSubscription(clientId: string) {
  const { rows } = await query(
    `SELECT s.id, s.client_id, s.plan_code, s.billing_cycle, s.status, s.current_period_end, s.cancel_at_period_end, s.amount_inr, s.intro_amount_inr, s.intro_days, s.starts_at, s.provider, s.created_at, p.name AS plan_name
     FROM subscriptions s JOIN subscription_plans p ON p.code=s.plan_code
     WHERE s.client_id=$1 AND s.status <> 'pending_payment'
       AND (s.razorpay_subscription_id IS NULL OR (s.current_period_end IS NOT NULL AND ($2::text IS NULL OR s.mode=$2)))
     ORDER BY (s.status IN ('active','past_due','paused')) DESC, s.created_at DESC LIMIT 1`, [clientId, paymentsMode()]);
  return rows[0] ?? null;
}

export async function paymentHistory(clientId: string) {
  const { rows } = await query(
    `SELECT y.razorpay_payment_id AS id, y.amount_paise, y.currency, y.method, y.paid_at, p.name AS plan_name
     FROM subscription_payments y JOIN subscriptions s ON s.id=y.subscription_id JOIN subscription_plans p ON p.code=s.plan_code
     WHERE s.client_id=$1 AND ($2::text IS NULL OR s.mode=$2) ORDER BY y.paid_at DESC LIMIT 60`, [clientId, paymentsMode()]);
  return rows;
}

/** Copies Razorpay's current state onto our row. Reading it fresh makes repeated or out-of-order webhooks harmless. */
export async function syncSubscription(razorpayId: string): Promise<RzpSubscription & { ourStatus: string }> {
  const s = await razorpay.getSubscription(razorpayId);
  let status = STATUS[s.status];
  if (!status) throw new Error(`Unknown Razorpay subscription status: ${s.status}`);
  let end: Date | null = s.current_end ? new Date(s.current_end * 1000) : null;
  let endsAfterIntro = false;
  const row = (await query("SELECT intro_amount_inr, starts_at, current_period_end FROM subscriptions WHERE razorpay_subscription_id=$1", [razorpayId])).rows[0];
  if (row?.intro_amount_inr) {
    // With a trial payment, Razorpay leaves "created" only once that payment is taken, then waits as
    // "authenticated" until the normal price starts. So the trial is paid and running.
    if (s.status === "authenticated") { status = "active"; end = row.starts_at; }
    // Cancelled during the trial: no more payments, but the days that were paid for stay usable.
    else if (s.status === "cancelled" && !end && row.current_period_end > new Date()) { status = "active"; endsAfterIntro = true; }
  }
  await query(
    `UPDATE subscriptions SET razorpay_status=$2, status=$3, current_period_end=COALESCE($4, current_period_end),
       cancel_at_period_end=cancel_at_period_end OR $5, updated_at=now()
     WHERE razorpay_subscription_id=$1`, [razorpayId, s.status, status, end, endsAfterIntro]);
  if (status === "active") await recordFirstPayment(razorpayId);
  return { ...s, ourStatus: status };
}

export async function recordPayment(razorpaySubscriptionId: string, p: RzpPayment) {
  if (p.status !== "captured") return;
  await query(
    `INSERT INTO subscription_payments(subscription_id, razorpay_payment_id, amount_paise, currency, method, paid_at)
     SELECT id, $2, $3, $4, $5, to_timestamp($6) FROM subscriptions WHERE razorpay_subscription_id=$1
     ON CONFLICT (razorpay_payment_id) DO NOTHING`,
    [razorpaySubscriptionId, p.id, p.amount, p.currency, p.method ?? null, p.created_at]);
}

/**
 * A plan can start without us hearing which payment started it: the webhook may carry no payment, or one that is not
 * captured yet, and the payment page may be closed early. So while none is recorded, ask Razorpay.
 * It never throws, because a plan that is paid for must work even if this history entry has to wait for the next check.
 */
async function recordFirstPayment(razorpayId: string) {
  try {
    const known = await query(
      "SELECT 1 FROM subscription_payments y JOIN subscriptions s ON s.id=y.subscription_id WHERE s.razorpay_subscription_id=$1 LIMIT 1", [razorpayId]);
    if (known.rowCount) return;
    const { items } = await razorpay.subscriptionInvoices(razorpayId);
    for (const i of items) if (i.status === "paid" && i.payment_id) await recordPayment(razorpayId, await razorpay.getPayment(i.payment_id));
  } catch (e) { console.error("first payment not recorded yet", razorpayId, e); }
}

async function unfinished(clientId: string) {
  const { rows } = await query(
    `SELECT * FROM subscriptions WHERE client_id=$1 AND mode=$2 AND razorpay_subscription_id IS NOT NULL
       AND razorpay_status <> ALL($3::text[]) ORDER BY created_at DESC`, [clientId, paymentsMode(), FINISHED]);
  return rows;
}

async function razorpayPlanId(code: string, name: string, cycle: Cycle, amount: number): Promise<string> {
  const key = [paymentsMode(), code, cycle, amount];
  const found = await query("SELECT razorpay_plan_id FROM razorpay_plans WHERE mode=$1 AND plan_code=$2 AND billing_cycle=$3 AND amount_inr=$4", key);
  if (found.rows[0]) return found.rows[0].razorpay_plan_id;
  const plan = await razorpay.createPlan(`DR.SEARCH ${name} (${cycle})`, cycle, amount);
  await query("INSERT INTO razorpay_plans(mode, plan_code, billing_cycle, amount_inr, razorpay_plan_id) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING", [...key, plan.id]);
  return plan.id;
}

/**
 * Returns the Razorpay subscription id to open Checkout with. A client never ends up with two autopays:
 * a running or just-paid plan blocks a new one, and an older open checkout is reused or cancelled first.
 *
 * trialDays is the trial the client was shown. The offer applies only when it matches the current one, so nobody gets
 * terms they did not see. App versions up to 10 know nothing of the trial: they show and get the normal price.
 */
export async function startSubscription(clientId: string, planCode: string, cycle: Cycle, trialDays: number | null = null): Promise<string> {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const lock = await db.query("SELECT pg_try_advisory_xact_lock(hashtextextended($1, 0)) AS ok", [`billing:${clientId}`]);
    if (!lock.rows[0].ok) throw new HttpError(409, "A payment is already being started. Please wait a moment.");

    const plan = (await query("SELECT * FROM subscription_plans WHERE code=$1 AND active", [planCode])).rows[0];
    if (!plan) throw new HttpError(404, "Plan not found");
    const amount: number | null = cycle === "monthly" ? plan.monthly_price_inr : plan.annual_price_inr;
    if (!amount) throw new HttpError(404, "This plan has no yearly option");

    const offered = cycle === "monthly" && plan.intro_price_inr && plan.intro_days === trialDays && await canHaveIntro(clientId);
    if (trialDays && !offered) throw new HttpError(409, "This offer has changed. Please close this page and open it again to see the current price.");
    const introAmount: number | null = trialDays ? plan.intro_price_inr : null;

    let reuse: string | null = null;
    for (const row of await unfinished(clientId)) {
      const { status, ourStatus } = await syncSubscription(row.razorpay_subscription_id);
      if (FINISHED.includes(status)) continue;
      if (status === "authenticated" && ourStatus !== "active") throw new HttpError(409, "Your payment is being confirmed. Please check again in a few minutes.");
      if (status !== "created") throw new HttpError(409, "You already have a plan. Cancel it before choosing another.");
      if (!reuse && row.plan_code === planCode && row.billing_cycle === cycle && row.amount_inr === amount && row.intro_amount_inr === introAmount && row.intro_days === trialDays
        && (!trialDays || Date.now() - row.created_at.getTime() < TRIAL_CHECKOUT_VALID_SECONDS * 500)) reuse = row.razorpay_subscription_id;
      else await stopNow(row.razorpay_subscription_id);
    }
    if (!reuse) {
      const rzpPlan = await razorpayPlanId(planCode, plan.name, cycle, amount);
      const validFor = trialDays ? TRIAL_CHECKOUT_VALID_SECONDS : CHECKOUT_VALID_SECONDS;
      const now = Math.floor(Date.now() / 1000);
      // The time the checkout stays open is added, so whoever pays at the last minute still gets every trial day.
      const startAt = trialDays ? now + trialDays * 86400 + validFor : null;
      const sub = await razorpay.createSubscription(rzpPlan, TOTAL_COUNT[cycle], now + validFor, { client_id: clientId },
        introAmount && trialDays && startAt ? { amountInr: introAmount, days: trialDays, startAt } : null);
      await query(
        `INSERT INTO subscriptions(client_id, plan_code, billing_cycle, status, razorpay_subscription_id, razorpay_status, mode, amount_inr, intro_amount_inr, intro_days, starts_at)
         VALUES ($1,$2,$3,'pending_payment',$4,$5,$6,$7,$8,$9,to_timestamp($10))`, [clientId, planCode, cycle, sub.id, sub.status, paymentsMode(), amount, introAmount, trialDays, startAt]);
      reuse = sub.id;
    }
    await db.query("COMMIT");
    return reuse;
  } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
}

/** Cancels immediately. Fine if Razorpay already ended it; any other failure is thrown so nobody keeps being charged unnoticed. */
async function stopNow(razorpayId: string) {
  try { await razorpay.cancelSubscription(razorpayId, false); }
  catch (e) {
    if (!(e instanceof RazorpayError) || e.upstreamStatus !== 400) throw e;
    const { status } = await razorpay.getSubscription(razorpayId);
    // "created" means nobody has paid or approved autopay, and it expires by itself within a day.
    if (status !== "created" && !FINISHED.includes(status)) throw e;
  }
  await syncSubscription(razorpayId);
}

/** Client cancels: a paid plan runs to the end of the period; one with a failed payment stops now. */
export async function cancelSubscription(clientId: string) {
  let changed = false;
  for (const row of await unfinished(clientId)) {
    const id = row.razorpay_subscription_id;
    const { status } = await syncSubscription(id);
    if (FINISHED.includes(status) || status === "created") continue;
    if (status === "active") {
      if (!row.cancel_at_period_end) {
        await razorpay.cancelSubscription(id, true);
        await query("UPDATE subscriptions SET cancel_at_period_end=true, updated_at=now() WHERE id=$1", [row.id]);
      }
    } else await stopNow(id);
    changed = true;
  }
  if (!changed) throw new HttpError(409, "There is no running plan to cancel");
}

/** Before a client's data is deleted: stop every autopay, in whichever mode it was made, or the deletion must not go ahead. */
export async function stopAllForDeletion(clientId: string) {
  const { rows } = await query(
    "SELECT razorpay_subscription_id AS id, mode FROM subscriptions WHERE client_id=$1 AND razorpay_subscription_id IS NOT NULL AND razorpay_status <> ALL($2::text[])",
    [clientId, FINISHED]);
  for (const r of rows) {
    if (r.mode === "test" && paymentsMode() !== "test") continue; // test money only
    await stopNow(r.id);
  }
}

/** Refreshes checkouts that were opened but not confirmed, e.g. when the client returns to the page. */
export async function refreshOpenCheckouts(clientId: string): Promise<{ confirming: boolean }> {
  let confirming = false;
  for (const row of await unfinished(clientId)) {
    if (row.status !== "pending_payment") continue;
    let waiting = row.razorpay_status === "authenticated";
    try { const s = await syncSubscription(row.razorpay_subscription_id); waiting = s.status === "authenticated" && s.ourStatus !== "active"; }
    catch (e) { console.error("checkout refresh", row.razorpay_subscription_id, e); } // still show the page
    if (waiting) confirming = true;
  }
  return { confirming };
}

/** Safety net for missed webhooks: re-reads plans whose period has ended and unfinished checkouts. */
export async function reconcileSubscriptions() {
  // Trials that were cancelled and are now over. Razorpay has already ended these, so there is nothing to ask it.
  await query(`UPDATE subscriptions SET status='cancelled', updated_at=now()
    WHERE status='active' AND cancel_at_period_end AND razorpay_status='cancelled' AND current_period_end < now()`);
  const { rows } = await query(
    `SELECT razorpay_subscription_id AS id FROM subscriptions WHERE mode=$1 AND razorpay_subscription_id IS NOT NULL
       AND razorpay_status <> ALL($2::text[]) AND (status <> 'active' OR current_period_end < now())
     ORDER BY updated_at LIMIT 100`, [paymentsMode(), FINISHED]);
  for (const r of rows) {
    try { await syncSubscription(r.id); } catch (e) { console.error("subscription reconcile", r.id, e); }
  }
  // Started plans whose payment is still not in our list. After a week it needs a person, so stop asking.
  const unpaid = await query(
    `SELECT razorpay_subscription_id AS id FROM subscriptions s WHERE mode=$1 AND razorpay_subscription_id IS NOT NULL
       AND current_period_end IS NOT NULL AND created_at > now() - interval '7 days'
       AND NOT EXISTS (SELECT 1 FROM subscription_payments y WHERE y.subscription_id=s.id)
     ORDER BY created_at LIMIT 100`, [paymentsMode()]);
  for (const r of unpaid.rows) await recordFirstPayment(r.id);
  return rows.length;
}
