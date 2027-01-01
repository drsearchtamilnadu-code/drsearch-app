import { useEffect, useState } from "react";
import { api } from "./api";

export const rupees = (n: number) => "₹" + n.toLocaleString("en-IN");

/** The plan's monthly price, as the server charges it. Null until it is known, so the app never shows a wrong price. */
export function usePlanPrice(): number | null {
  const [price, setPrice] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    api<{ monthlyPriceInr: number }>("/pricing").then((r) => { if (on) setPrice(r.monthlyPriceInr); }).catch(() => {});
    return () => { on = false; };
  }, []);
  return price;
}
