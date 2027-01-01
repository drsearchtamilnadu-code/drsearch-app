import { query } from "../db.js";
import { config } from "../config.js";
import { paymentsMode } from "./razorpay.js";

/**
 * The small price used only in the test version, or null for the normal price in the database.
 * It needs TEST_LOGINS=true (test server only) and is ignored with live Razorpay keys, so real clients never get it.
 */
export function testPriceInr(): number | null {
  return config.testLogins && paymentsMode() !== "live" ? config.testPlanPriceInr : null;
}

/** A plan's monthly price as charged by this server. */
export const monthlyPriceInr = (databasePrice: number): number => testPriceInr() ?? databasePrice;

/** The monthly price of the one plan the app sells. */
export async function appPriceInr(): Promise<number> {
  const { rows } = await query("SELECT monthly_price_inr FROM subscription_plans WHERE code='starter'");
  return monthlyPriceInr(rows[0].monthly_price_inr);
}
