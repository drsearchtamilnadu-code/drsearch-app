/** Web preview: no Razorpay or Google Play SDKs. Real payments run only in the Android app. */
export type PayResult = "active" | "confirming" | "cancelled";
export async function razorpayCheckout(_opts: Record<string, unknown>): Promise<{ razorpay_payment_id: string; razorpay_subscription_id: string; razorpay_signature: string } | null> {
  throw new Error("Payments open in the Android app. In this preview, use the demo.");
}
export async function playSubscribe(_productId: string, _accountId: string): Promise<{ productId: string; purchaseToken: string; finish(): Promise<void> } | null> {
  throw new Error("Google Play payments open in the Android app. In this preview, use the demo.");
}
