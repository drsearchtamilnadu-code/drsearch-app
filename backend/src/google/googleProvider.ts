import { config } from "../config.js";
import { GBP_SCOPE, GoogleApiError, type GbpDailyMetrics, type GbpPhotos, type GbpPlace, type GbpPostInput, type GbpProvider, type GbpReview, type GbpService, type GbpServiceSection } from "./provider.js";

// Official endpoints (checked 2026-12-16). Reviews use v4.9, which Google says remains available with no
// deprecation announced; a v1alpha Reviews API exists (PATCH locations/*/reviews/*/reply) for a later migration.
const ACCOUNTS = "https://mybusinessaccountmanagement.googleapis.com/v1/accounts";
const INFO = "https://mybusinessbusinessinformation.googleapis.com/v1";
const V4 = "https://mybusiness.googleapis.com/v4";
const PERFORMANCE = "https://businessprofileperformance.googleapis.com/v1";
/** Google counts a person once a day on each of these four, so their sum is "times shown" per device and place. */
const METRICS: Record<string, "impressions" | "calls" | "directions" | "websiteClicks"> = {
  BUSINESS_IMPRESSIONS_DESKTOP_MAPS: "impressions", BUSINESS_IMPRESSIONS_DESKTOP_SEARCH: "impressions",
  BUSINESS_IMPRESSIONS_MOBILE_MAPS: "impressions", BUSINESS_IMPRESSIONS_MOBILE_SEARCH: "impressions",
  CALL_CLICKS: "calls", BUSINESS_DIRECTION_REQUESTS: "directions", WEBSITE_CLICKS: "websiteClicks",
};

export { GoogleApiError };

async function call(url: string, token: string, init: RequestInit = {}) {
  const r = await fetch(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}`, "Content-Type": "application/json" } });
  if (!r.ok) throw new GoogleApiError(r.status, await r.text());
  return r.json();
}

/** Reads every page of a Google list, up to maxPages. */
async function listAll(url: string, token: string, key: string, maxPages: number): Promise<any[]> {
  const out: any[] = [];
  let pageToken = "";
  for (let i = 0; i < maxPages; i++) {
    const j = await call(pageToken ? `${url}${url.includes("?") ? "&" : "?"}pageToken=${encodeURIComponent(pageToken)}` : url, token);
    out.push(...(j[key] ?? []));
    pageToken = j.nextPageToken ?? "";
    if (!pageToken) break;
  }
  return out;
}

const STARS: Record<string, 1 | 2 | 3 | 4 | 5> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };

export class GoogleProvider implements GbpProvider {
  readonly mode = "live" as const;

  authUrl(state: string) {
    const p = new URLSearchParams({
      client_id: config.google.clientId, redirect_uri: config.google.redirectUrl, response_type: "code",
      scope: GBP_SCOPE, access_type: "offline", prompt: "consent", include_granted_scopes: "true", state,
    });
    return `https://accounts.google.com/o/oauth2/v2/auth?${p}`;
  }

  async exchangeCode(code: string) {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ code, client_id: config.google.clientId, client_secret: config.google.clientSecret,
        redirect_uri: config.google.redirectUrl, grant_type: "authorization_code" }),
    });
    if (!r.ok) throw new GoogleApiError(r.status, await r.text());
    const j = await r.json();
    return { accessToken: j.access_token, refreshToken: j.refresh_token, expiresAt: new Date(Date.now() + j.expires_in * 1000) };
  }

  async refreshAccessToken(refreshToken: string) {
    const r = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ client_id: config.google.clientId, client_secret: config.google.clientSecret,
        refresh_token: refreshToken, grant_type: "refresh_token" }),
    });
    if (!r.ok) throw new GoogleApiError(r.status, await r.text());
    const j = await r.json();
    return { accessToken: j.access_token, expiresAt: new Date(Date.now() + j.expires_in * 1000) };
  }

  async revoke(token: string) {
    await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ token }),
    });
  }

  async listAccounts(token: string) {
    return (await listAll(ACCOUNTS, token, "accounts", 10)).map((a: any) => ({ name: a.name, displayName: a.accountName }));
  }

  async listLocations(token: string, accountName: string) {
    return (await listAll(`${INFO}/${accountName}/locations?readMask=name,title,categories,storefrontAddress,metadata&pageSize=100`, token, "locations", 10)).map((l: any) => ({
      name: l.name, title: l.title, category: l.categories?.primaryCategory?.displayName,
      address: l.storefrontAddress?.addressLines?.join(", "), locality: l.storefrontAddress?.locality,
      verified: l.metadata?.hasVoiceOfMerchant === true, // Google leaves the field out when it is false
    }));
  }

  async listReviews(token: string, accountName: string, locationName: string): Promise<GbpReview[]> {
    // Newest first, at most 500 reviews per sync so one busy profile cannot use up the shared quota.
    return (await listAll(`${V4}/${accountName}/${locationName}/reviews?pageSize=50`, token, "reviews", 10)).map((r: any) => ({
      name: r.name, reviewerName: r.reviewer?.displayName, starRating: STARS[r.starRating] ?? 3,
      comment: r.comment, createTime: r.createTime, replyComment: r.reviewReply?.comment,
    }));
  }

  async replyToReview(token: string, reviewName: string, comment: string) {
    const raw = await call(`${V4}/${reviewName}/reply`, token, { method: "PUT", body: JSON.stringify({ comment }) });
    return { ok: true as const, raw };
  }

  /** v4 localPosts.create. CALL buttons use the profile's phone number, so they carry no URL. */
  async createPost(token: string, accountName: string, locationName: string, p: GbpPostInput) {
    const body: any = { languageCode: p.languageCode, summary: p.summary, topicType: p.topicType };
    if (p.cta) body.callToAction = p.cta.type === "CALL" ? { actionType: "CALL" } : { actionType: p.cta.type, url: p.cta.url };
    if (p.event) body.event = { title: p.event.title, schedule: { ...dateTime("start", p.event.start), ...dateTime("end", p.event.end) } };
    if (p.offer) body.offer = { couponCode: p.offer.couponCode || undefined, termsConditions: p.offer.terms || undefined };
    if (p.mediaUrl) body.media = [{ mediaFormat: "PHOTO", sourceUrl: p.mediaUrl }];
    const j = await call(`${V4}/${accountName}/${locationName}/localPosts`, token, { method: "POST", body: JSON.stringify(body) });
    return { name: j.name, searchUrl: j.searchUrl };
  }

  /** Business Information API: categories + serviceItems of one location. */
  async getServices(token: string, locationName: string): Promise<GbpServiceSection> {
    const l = await call(`${INFO}/${locationName}?readMask=categories,serviceItems`, token);
    const cat = (c: any) => ({ name: c.name, displayName: c.displayName });
    // Google's predefined services carry only an id; their readable names are listed under the categories.
    const names = new Map<string, string>([l.categories?.primaryCategory, ...(l.categories?.additionalCategories ?? [])]
      .flatMap((c: any) => c?.serviceTypes ?? []).map((t: any) => [t.serviceTypeId, t.displayName]));
    return {
      primaryCategory: l.categories?.primaryCategory ? cat(l.categories.primaryCategory) : undefined,
      additionalCategories: (l.categories?.additionalCategories ?? []).map(cat),
      services: (l.serviceItems ?? []).map((s: any): GbpService => s.structuredServiceItem
        ? { displayName: names.get(s.structuredServiceItem.serviceTypeId) ?? s.structuredServiceItem.serviceTypeId, serviceTypeId: s.structuredServiceItem.serviceTypeId, description: s.structuredServiceItem.description }
        : { displayName: s.freeFormServiceItem?.label?.displayName ?? "", description: s.freeFormServiceItem?.label?.description, category: s.freeFormServiceItem?.category }),
    };
  }

  async getReviewUrl(token: string, locationName: string): Promise<string | null> {
    return (await call(`${INFO}/${locationName}?readMask=metadata`, token)).metadata?.newReviewUri ?? null;
  }

  async getDailyMetrics(token: string, locationName: string, from: string, to: string): Promise<GbpDailyMetrics[]> {
    const q = new URLSearchParams(Object.keys(METRICS).map((m) => ["dailyMetrics", m]));
    for (const [name, value] of [["start_date", from], ["end_date", to]] as const) {
      const [y, m, d] = value.split("-").map(Number);
      q.set(`dailyRange.${name}.year`, String(y)); q.set(`dailyRange.${name}.month`, String(m)); q.set(`dailyRange.${name}.day`, String(d));
    }
    const j = await call(`${PERFORMANCE}/${locationName}:fetchMultiDailyMetricsTimeSeries?${q}`, token);
    const days = new Map<string, GbpDailyMetrics>();
    for (const series of (j.multiDailyMetricTimeSeries ?? []).flatMap((x: any) => x.dailyMetricTimeSeries ?? [])) {
      const field = METRICS[series.dailyMetric];
      if (!field) continue;
      for (const v of series.timeSeries?.datedValues ?? []) {
        const day = `${v.date.year}-${String(v.date.month).padStart(2, "0")}-${String(v.date.day).padStart(2, "0")}`;
        const row = days.get(day) ?? { day, impressions: 0, calls: 0, directions: 0, websiteClicks: 0 };
        row[field] += Number(v.value ?? 0); // Google leaves the value out when it is zero
        days.set(day, row);
      }
    }
    return [...days.values()];
  }

  async getPhotos(token: string, accountName: string, locationName: string): Promise<GbpPhotos> {
    const items = await listAll(`${V4}/${accountName}/${locationName}/media?pageSize=100`, token, "mediaItems", 3);
    const url = (...categories: string[]) => {
      const m = items.find((x) => x.mediaFormat !== "VIDEO" && categories.includes(x.locationAssociation?.category));
      return m?.googleUrl ?? m?.thumbnailUrl;
    };
    return { logoUrl: url("PROFILE", "LOGO"), coverUrl: url("COVER") };
  }

  async getPlace(token: string, locationName: string): Promise<GbpPlace> {
    const l = await call(`${INFO}/${locationName}?readMask=metadata,latlng,storefrontAddress`, token);
    return { placeId: l.metadata?.placeId, latitude: l.latlng?.latitude, longitude: l.latlng?.longitude, locality: l.storefrontAddress?.locality };
  }

  async updateServices(token: string, locationName: string, services: GbpService[]) {
    const serviceItems = services.map((s) => s.serviceTypeId
      ? { structuredServiceItem: { serviceTypeId: s.serviceTypeId, description: s.description || undefined } }
      : { freeFormServiceItem: { category: s.category, label: { displayName: s.displayName, description: s.description || undefined, languageCode: "en" } } });
    await call(`${INFO}/${locationName}?updateMask=serviceItems`, token, { method: "PATCH", body: JSON.stringify({ serviceItems }) });
  }
}

/** "2026-12-24T18:30" -> Google Date + TimeOfDay fields. */
function dateTime(prefix: "start" | "end", iso: string) {
  const [d, t = "00:00"] = iso.split("T");
  const [year, month, day] = d.split("-").map(Number);
  const [hours, minutes] = t.split(":").map(Number);
  return { [`${prefix}Date`]: { year, month, day }, [`${prefix}Time`]: { hours, minutes } };
}
