function req(name: string, fallback?: string): string {
  const v = process.env[name] ?? fallback;
  if (v === undefined || v === "") throw new Error(`Missing required env var ${name}`);
  return v;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  databaseUrl: req("DATABASE_URL", "postgres://drsearch:drsearch@localhost:5432/drsearch"),
  jwtSecret: req("JWT_SECRET", process.env.NODE_ENV === "production" ? undefined : "dev-only-secret"),
  tokenEncryptionKey: process.env.TOKEN_ENCRYPTION_KEY ?? "",
  claudeModel: process.env.CLAUDE_MODEL ?? "claude-opus-5-5",
  /** Public address of this server, printed into QR codes. Render sets RENDER_EXTERNAL_URL by itself. */
  publicUrl: (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${process.env.PORT ?? 4000}`).replace(/\/+$/, ""),
  supportEmail: process.env.SUPPORT_EMAIL ?? "",
  /** TEST VERSION ONLY: one-tap test sign-ins (routes/testLogin.ts). Never set on the live server. */
  testLogins: process.env.TEST_LOGINS === "true",
  /** Code the test logins ask for. Required (8+ characters) once GBP_MODE=live, because real profiles are then reachable. */
  testLoginCode: process.env.TEST_LOGIN_CODE ?? "",
  /** Monthly plan price in rupees on the test server, so payments can be tried with a small amount (services/pricing.ts). */
  testPlanPriceInr: Math.max(1, Math.floor(Number(process.env.TEST_PLAN_PRICE_INR)) || 5),
  gbpMode: (process.env.GBP_MODE ?? "mock") as "mock" | "live",
  razorpay: {
    keyId: process.env.RAZORPAY_KEY_ID ?? "",
    keySecret: process.env.RAZORPAY_KEY_SECRET ?? "",
    webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET ?? "",
  },
  play: {
    packageName: process.env.PLAY_PACKAGE_NAME ?? "in.drsearch.app",
    productId: process.env.PLAY_PRODUCT_ID ?? "drsearch_plan_999",
    serviceAccountJson: process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON ?? "",
    rtdnSecret: process.env.PLAY_RTDN_SECRET ?? "",
  },
  google: {
    /** OAuth client IDs whose Google ID tokens the app may send (comma separated: web client, Android client). */
    signinClientIds: (process.env.GOOGLE_SIGNIN_CLIENT_IDS || "1043352127809-eju103g7ulkvt1u6vu4v9legj5ke1ki0.apps.googleusercontent.com").split(",").map((s) => s.trim()).filter(Boolean),
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
    clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
    redirectUrl: process.env.GOOGLE_OAUTH_REDIRECT_URL ?? "",
  },
};
