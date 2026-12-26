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
  supportEmail: process.env.SUPPORT_EMAIL ?? "",
  gbpMode: (process.env.GBP_MODE ?? "mock") as "mock" | "live",
  google: {
    clientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? "",
    clientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? "",
    redirectUrl: process.env.GOOGLE_OAUTH_REDIRECT_URL ?? "",
  },
};
