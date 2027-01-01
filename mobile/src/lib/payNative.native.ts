import RazorpayCheckout from "react-native-razorpay";
import { fetchProducts, finishTransaction, initConnection, purchaseErrorListener, purchaseUpdatedListener, requestPurchase, type Purchase } from "expo-iap";

/** Opens Razorpay's native checkout for a subscription. Returns Checkout's three fields, or null if the person closed it. */
export async function razorpayCheckout(opts: Record<string, unknown>) {
  try {
    return await RazorpayCheckout.open(opts as any) as { razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string };
  } catch (e: any) {
    // Code 2 / "Payment cancelled by user" means the sheet was closed.
    const desc = String(e?.description ?? e?.error?.description ?? e?.message ?? "");
    if (e?.code === 0 || e?.code === 2 || /cancel/i.test(desc)) return null;
    throw new Error(desc && desc !== "undefined" ? desc : "Payment failed. Please try again.");
  }
}

/**
 * Starts the Google Play subscription purchase and waits for Play's answer.
 * The caller verifies the token on our server, then calls finish() so Play doesn't refund it.
 */
export async function playSubscribe(productId: string, accountId: string) {
  await initConnection();
  const products = await fetchProducts({ skus: [productId], type: "subs" }) as any[];
  const product = products?.find((p) => p.id === productId);
  if (!product) throw new Error("The DR.SEARCH AI plan isn't available on Google Play yet. Please choose Razorpay or message us on WhatsApp.");
  const offer = (product.subscriptionOffers ?? [])[0];
  return new Promise<{ productId: string; purchaseToken: string; finish(): Promise<void> } | null>((resolve, reject) => {
    const ok = purchaseUpdatedListener((p: Purchase) => {
      if (p.productId !== productId) return;
      ok.remove(); err.remove();
      const token = (p as any).purchaseToken ?? (p as any).purchaseTokenAndroid;
      if (!token) { reject(new Error("Google Play didn't return a purchase. Please try again.")); return; }
      resolve({ productId, purchaseToken: token, finish: () => finishTransaction({ purchase: p, isConsumable: false }).then(() => {}) });
    });
    const err = purchaseErrorListener((e: any) => {
      ok.remove(); err.remove();
      if (/cancel/i.test(String(e?.code ?? "")) || /cancel/i.test(String(e?.message ?? ""))) resolve(null);
      else reject(new Error(e?.message ?? "Google Play payment failed. Please try again."));
    });
    requestPurchase({
      type: "subs",
      request: { google: { skus: [productId], obfuscatedAccountId: accountId,
        subscriptionOffers: offer?.offerTokenAndroid ? [{ sku: productId, offerToken: offer.offerTokenAndroid }] : undefined } },
    }).catch((e) => { ok.remove(); err.remove(); reject(e); });
  });
}
