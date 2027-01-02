/**
 * The ONLY place the app talks to Google Business Profile.
 * MockProvider is used until Google approves API access (GBP_MODE=mock).
 * GoogleProvider uses official endpoints only: no scraping, no browser automation.
 */
export interface GbpAccount { name: string; displayName: string }
/** `verified` = Google has verified the profile and it is in good standing ("Voice of Merchant"), so it can be managed. */
export interface GbpLocation { name: string; title: string; category?: string; address?: string; locality?: string; verified: boolean }
/** One day of Business Profile performance. `day` is YYYY-MM-DD. */
export interface GbpDailyMetrics { day: string; impressions: number; calls: number; directions: number; websiteClicks: number }
export interface GbpPhotos { logoUrl?: string; coverUrl?: string }
export interface GbpPlace { placeId?: string; latitude?: number; longitude?: number; locality?: string }
export interface GbpReview {
  name: string; reviewerName?: string; starRating: 1 | 2 | 3 | 4 | 5;
  comment?: string; createTime: string; replyComment?: string;
}
export interface GbpTokens { accessToken: string; refreshToken?: string; expiresAt: Date }

export type PostTopic = "STANDARD" | "EVENT" | "OFFER";
export type CtaType = "BOOK" | "ORDER" | "SHOP" | "LEARN_MORE" | "SIGN_UP" | "CALL";
/** A Google post to create (v4 localPosts). Dates are ISO strings in the business's local time. */
export interface GbpPostInput {
  topicType: PostTopic; summary: string; languageCode: string;
  cta?: { type: CtaType; url?: string };
  event?: { title: string; start: string; end: string };
  offer?: { couponCode?: string; terms?: string };
  mediaUrl?: string;
}
/** One entry of a location's Services section. Structured = one of Google's predefined services. */
export interface GbpService { displayName: string; description?: string; serviceTypeId?: string; category?: string }
export interface GbpServiceSection {
  primaryCategory?: { name: string; displayName: string };
  additionalCategories: { name: string; displayName: string }[];
  services: GbpService[];
}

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
  createPost(accessToken: string, accountName: string, locationName: string, post: GbpPostInput): Promise<{ name: string; searchUrl?: string }>;
  getServices(accessToken: string, locationName: string): Promise<GbpServiceSection>;
  /** Replaces the whole Services section. Google may hold the edit for review before it shows publicly. */
  updateServices(accessToken: string, locationName: string, services: GbpService[]): Promise<void>;
  /** Google's own "write a review" link for the location, or null when Google gives none. */
  getReviewUrl(accessToken: string, locationName: string): Promise<string | null>;
  /** Daily impressions, calls, direction requests and website clicks. Google reports them a few days late. */
  getDailyMetrics(accessToken: string, locationName: string, from: string, to: string): Promise<GbpDailyMetrics[]>;
  /** The profile's own logo and cover photo. */
  getPhotos(accessToken: string, accountName: string, locationName: string): Promise<GbpPhotos>;
  getPlace(accessToken: string, locationName: string): Promise<GbpPlace>;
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
  /** Our own Google Cloud project is missing an API: a setup fault, not the client removing access. */
  get isApiDisabled() { return this.status === 403 && /SERVICE_DISABLED|accessNotConfigured/.test(this.body); }
  get isPermissionDenied() { return this.status === 403 && !this.isApiDisabled; }
  get isRetryable() { return this.status === 429 || this.status >= 500; }
}
