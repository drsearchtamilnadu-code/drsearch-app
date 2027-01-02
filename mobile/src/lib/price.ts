import { useEffect, useState } from "react";
import { api } from "./api";

export const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

/** monthly: the normal price. trial: what the trial costs and how long it lasts, or null when this client has no offer. */
export interface Price { monthly: number; trial: { price: number; days: number } | null }
interface Offer { trialPriceInr?: number | null; trialDays?: number | null }
const trialOf = (o: Offer) => o.trialPriceInr && o.trialDays ? { price: o.trialPriceInr, days: o.trialDays } : null;

/**
 * The price from the server, so the app never shows a wrong one. Null until it is known.
 * Signed in, it is this client's own price; on the sign-in screen it is the price for a new client.
 */
export function usePlanPrice(signedIn: boolean): Price | null {
  const [price, setPrice] = useState<Price | null>(null);
  useEffect(() => {
    let on = true;
    const load: Promise<Price> = signedIn
      ? api<Offer & { priceInr: number }>("/billing/options").then((r) => ({ monthly: r.priceInr, trial: trialOf(r) }))
      : api<Offer & { monthlyPriceInr: number }>("/pricing").then((r) => ({ monthly: r.monthlyPriceInr, trial: trialOf(r) }));
    load.then((p) => { if (on) setPrice(p); }).catch(() => {});
    return () => { on = false; };
  }, [signedIn]);
  return price;
}

/** One line with the whole price, e.g. "₹5 for 3 days, then ₹999 a month". */
export const priceLine = (p: Price) => p.trial ? `${rupees(p.trial.price)} for ${p.trial.days} days, then ${rupees(p.monthly)} a month` : `${rupees(p.monthly)} a month`;
