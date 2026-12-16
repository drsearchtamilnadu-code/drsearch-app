/**
 * The ONLY place the app talks to Google Business Profile.
 * MockProvider is used until Google approves API access (GBP_MODE=mock).
 * GoogleProvider uses official endpoints only: no scraping, no browser automation.
 */
export interface GbpAccount { name: string; displayName: string }
export interface GbpLocation { name: string; title: string; category?: string; address?: string }
export interface GbpReview {
  name: string; reviewerName?: string; starRating: 1 | 2 | 3 | 4 | 5;
  comment?: string; createTime: string; replyComment?: string;
}
export interface GbpTokens { accessToken: string; refreshToken?: string; expiresAt: Date }

export interface GbpProvider {
  readonly mode: "mock" | "live";
  authUrl(state: string): string;
  exchangeCode(code: string): Promise<GbpTokens>;
  refreshAccessToken(refreshToken: string): Promise<GbpTokens>;
  revoke(token: string): Promise<void>;
  listAccounts(accessToken: string): Promise<GbpAccount[]>;
  listLocations(accessToken: string, accountName: string): Promise<GbpLocation[]>;
  listReviews(accessToken: string, accountName: string, locationName: string): Promise<GbpReview[]>;
  replyToReview(accessToken: string, reviewName: string, comment: string): Promise<{ ok: true; raw: unknown }>;
}

export const GBP_SCOPE = "https://www.googleapis.com/auth/business.manage";

/** Connection statuses shown on the admin API configuration page. */
export type ApiStatus =
  | "not_configured" | "approval_pending" | "api_approved" | "oauth_configured"
  | "connected" | "authorization_expired" | "permission_revoked" | "api_error";

/** Raised for Google API failures. Auth failures are never retried automatically. */
export class GoogleApiError extends Error {
  constructor(public status: number, public body: string) { super(`Google API ${status}`); }
  /** Refresh token no longer valid: user must reconnect. */
  get isExpiredGrant() { return this.status === 400 && this.body.includes("invalid_grant"); }
  get isUnauthorized() { return this.status === 401; }
  get isPermissionDenied() { return this.status === 403; }
  get isRetryable() { return this.status === 429 || this.status >= 500; }
}
