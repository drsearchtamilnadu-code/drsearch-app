import { query } from "../db.js";
import { paymentsMode } from "./razorpay.js";

/**
 * trialPriceInr and trialDays are set together, or both null when there is no offer.
 * introPriceInr is always null: app versions up to 10 read it as "the first month costs this", which is no longer true.
 * Without it they show the normal price, and that is also what they are charged (see startSubscription).
 */
export interface Price { monthlyPriceInr: number; introPriceInr: null; trialPriceInr: number | null; trialDays: number | null }

/** The price of the one plan the app sells, as a new client sees it. */
export async function newClientPrice(): Promise<Price> {
  const { rows } = await query("SELECT monthly_price_inr, intro_price_inr, intro_days FROM subscription_plans WHERE code='starter'");
  const p = rows[0];
  const offer = p.intro_price_inr && p.intro_days;
  return { monthlyPriceInr: p.monthly_price_inr, introPriceInr: null, trialPriceInr: offer ? p.intro_price_inr : null, trialDays: offer ? p.intro_days : null };
}

/** The trial offer is for a new client's first business: not for businesses added later, nor once any plan has run. */
export async function canHaveIntro(clientId: string): Promise<boolean> {
  const { rowCount } = await query(
    `SELECT 1 FROM clients WHERE id=$1 AND NOT intro_allowed
     UNION ALL SELECT 1 FROM subscriptions WHERE client_id=$1 AND current_period_end IS NOT NULL
       AND (provider <> 'razorpay' OR $2::text IS NULL OR mode=$2) LIMIT 1`, [clientId, paymentsMode()]);
  return !rowCount;
}

/** The price this client pays if they start the plan now. */
export async function priceFor(clientId: string | null | undefined): Promise<Price> {
  const price = await newClientPrice();
  return clientId && !(await canHaveIntro(clientId)) ? { ...price, trialPriceInr: null, trialDays: null } : price;
}
