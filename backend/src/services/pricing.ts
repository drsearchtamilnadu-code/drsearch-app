import { query } from "../db.js";
import { paymentsMode } from "./razorpay.js";

export interface Price { monthlyPriceInr: number; introPriceInr: number | null }

/** The price of the one plan the app sells, as a new client sees it. */
export async function newClientPrice(): Promise<Price> {
  const { rows } = await query("SELECT monthly_price_inr, intro_price_inr FROM subscription_plans WHERE code='starter'");
  return { monthlyPriceInr: rows[0].monthly_price_inr, introPriceInr: rows[0].intro_price_inr };
}

/** The first-month offer is for new clients: once any plan of theirs has run, they pay the normal price. */
export async function canHaveIntro(clientId: string): Promise<boolean> {
  const { rowCount } = await query(
    `SELECT 1 FROM subscriptions WHERE client_id=$1 AND current_period_end IS NOT NULL
       AND (provider <> 'razorpay' OR $2::text IS NULL OR mode=$2) LIMIT 1`, [clientId, paymentsMode()]);
  return !rowCount;
}

/** The price this client pays if they start the plan now. */
export async function priceFor(clientId: string | null | undefined): Promise<Price> {
  const price = await newClientPrice();
  return clientId && !(await canHaveIntro(clientId)) ? { ...price, introPriceInr: null } : price;
}
