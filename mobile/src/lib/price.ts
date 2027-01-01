import { useEffect, useState } from "react";
import { api } from "./api";

export const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

/** monthly: the normal price. intro: what the first month costs, or null when this client has no first-month offer. */
export interface Price { monthly: number; intro: number | null }

/**
 * The price from the server, so the app never shows a wrong one. Null until it is known.
 * Signed in, it is this client's own price; on the sign-in screen it is the price for a new client.
 */
export function usePlanPrice(signedIn: boolean): Price | null {
  const [price, setPrice] = useState<Price | null>(null);
  useEffect(() => {
    let on = true;
    const load: Promise<Price> = signedIn
      ? api<{ priceInr: number; introPriceInr?: number | null }>("/billing/options").then((r) => ({ monthly: r.priceInr, intro: r.introPriceInr ?? null }))
      : api<{ monthlyPriceInr: number; introPriceInr: number | null }>("/pricing").then((r) => ({ monthly: r.monthlyPriceInr, intro: r.introPriceInr }));
    load.then((p) => { if (on) setPrice(p); }).catch(() => {});
    return () => { on = false; };
  }, [signedIn]);
  return price;
}

/** One line with the whole price, e.g. "₹5 for the first month, then ₹999 a month". */
export const priceLine = (p: Price) => p.intro ? `${rupees(p.intro)} for the first month, then ${rupees(p.monthly)} a month` : `${rupees(p.monthly)} a month`;
