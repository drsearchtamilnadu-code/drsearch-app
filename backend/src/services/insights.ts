import { query } from "../db.js";
import { getProvider } from "../google/index.js";
import { GoogleApiError } from "../google/provider.js";
import { placesRankApi, type RankApi } from "../google/ranking.js";
import { getAccessToken } from "./googleAuth.js";
import { syncLocationReviews } from "./reviews.js";

/** Two 90-day periods (so the longest view can be compared with the one before it), plus Google's delay of a few days. */
const HISTORY_DAYS = 190;
const MAX_KEYWORDS = 5;
const day = (d: Date) => d.toISOString().slice(0, 10);

/**
 * These reads are extras: a failure here must not mark the client's Google connection as broken, so they don't go
 * through withGoogle. `due` is claimed first, so two open phones don't ask Google twice; a failure is retried in 15 minutes.
 */
async function whenDue(column: "profile_due_at" | "metrics_due_at", locationId: string, hours: number, work: () => Promise<void>): Promise<void> {
  const claimed = await query(
    `UPDATE business_locations SET ${column}=now() + interval '15 minutes' WHERE id=$1 AND (${column} IS NULL OR ${column} <= now()) RETURNING id`, [locationId]);
  if (!claimed.rowCount) return;
  await work();
  await query(`UPDATE business_locations SET ${column}=now() + make_interval(hours => $2) WHERE id=$1`, [locationId, hours]);
}

const quietly = (what: string, id: string) => (e: unknown) =>
  console.error(what, id, e instanceof GoogleApiError ? `${e.status} ${e.body.slice(0, 300)}` : String((e as Error)?.message ?? e));

const https = (u?: string | null) => (u && /^https:\/\//.test(u) ? u : null);

/** Logo, cover photo and place. Google says photo addresses can change, so they are read again every day. */
async function syncProfile(l: any) {
  await whenDue("profile_due_at", l.id, 24, async () => {
    const token = await getAccessToken(l.google_account_id);
    const g = getProvider();
    const [photos, place] = await Promise.allSettled([g.getPhotos(token, l.google_account_name, l.google_location_name), g.getPlace(token, l.google_location_name)]);
    if (photos.status === "fulfilled") await query("UPDATE business_locations SET logo_url=$2, cover_url=$3 WHERE id=$1", [l.id, https(photos.value.logoUrl), https(photos.value.coverUrl)]);
    if (place.status === "fulfilled") await query("UPDATE business_locations SET place_id=$2, latitude=$3, longitude=$4, locality=COALESCE($5, locality) WHERE id=$1",
      [l.id, place.value.placeId ?? null, place.value.latitude ?? null, place.value.longitude ?? null, place.value.locality ?? null]);
    for (const r of [photos, place]) if (r.status === "rejected") throw r.reason;
  }).catch(quietly("profile read", l.id));
}

async function syncMetrics(l: any) {
  try {
    await whenDue("metrics_due_at", l.id, 6, async () => {
      const token = await getAccessToken(l.google_account_id);
      const rows = await getProvider().getDailyMetrics(token, l.google_location_name, day(new Date(Date.now() - HISTORY_DAYS * 86_400_000)), day(new Date()));
      await query(
        `INSERT INTO location_daily_metrics(location_id, day, impressions, calls, directions, website_clicks)
         SELECT $1, * FROM unnest($2::date[], $3::int[], $4::int[], $5::int[], $6::int[])
         ON CONFLICT (location_id, day) DO UPDATE SET impressions=EXCLUDED.impressions, calls=EXCLUDED.calls, directions=EXCLUDED.directions, website_clicks=EXCLUDED.website_clicks`,
        [l.id, rows.map((r) => r.day), rows.map((r) => r.impressions), rows.map((r) => r.calls), rows.map((r) => r.directions), rows.map((r) => r.websiteClicks)]);
      await query("UPDATE business_locations SET metrics_error=NULL WHERE id=$1", [l.id]);
    });
  } catch (e) {
    quietly("performance read", l.id)(e);
    await query("UPDATE business_locations SET metrics_error=$2 WHERE id=$1", [l.id, e instanceof GoogleApiError && e.isApiDisabled ? "api_disabled" : "failed"]);
  }
}

/** Keywords the business has chosen, those naming a place first because they are the ones people search locally. */
async function trackedKeywords(clientId: string): Promise<string[]> {
  const { rows } = await query(
    "SELECT lower(keyword) AS k FROM keyword_suggestions WHERE client_id=$1 AND selected ORDER BY (kind='local') DESC, (kind='service') DESC, created_at, keyword LIMIT $2", [clientId, MAX_KEYWORDS]);
  return rows.map((r) => r.k);
}

/** Checks each keyword at most once a day. */
async function syncRanks(l: any, keywords: string[], api: RankApi) {
  const fresh = new Set((await query("SELECT keyword FROM keyword_ranks WHERE location_id=$1 AND checked_at > now() - interval '24 hours'", [l.id])).rows.map((r) => r.keyword));
  await Promise.all(keywords.filter((k) => !fresh.has(k)).map(async (k) => {
    try {
      const position = await api.position(k, { placeId: l.place_id, latitude: l.latitude, longitude: l.longitude });
      await query(
        `INSERT INTO keyword_ranks(location_id, keyword, position) VALUES ($1,$2,$3)
         ON CONFLICT (location_id, keyword) DO UPDATE SET position=$3, checked_at=now()`, [l.id, k, position]);
    } catch (e) { quietly("ranking", l.id)(e); }
  }));
}

/** Sample positions for sample locations, so the screen can be tried before real data. Always shown with the sample-data notice. */
const sampleRankApi: RankApi = { enabled: () => true, position: async (k) => (k.length % 9) + 1 };

const managed = (clientId: string, locationId?: string) => query(
  `SELECT l.*, g.google_account_name FROM business_locations l LEFT JOIN google_accounts g ON g.id=l.google_account_id
   WHERE l.client_id=$1 AND l.is_managed AND ($2::uuid IS NULL OR l.id=$2)`, [clientId, locationId ?? null]).then((r) => r.rows);

type Sums = { impressions: number; calls: number; directions: number; website_clicks: number };

/**
 * Impressions, calls and ranking for the Home dashboard. Numbers come only from Google; when Google gives none,
 * the status says why and no number is returned.
 */
export async function clientInsights(clientId: string, days: number, locationId?: string, ranks: RankApi = placesRankApi) {
  const before = await managed(clientId, locationId);
  const readable = before.filter((l) => l.google_account_id && l.is_mock === (getProvider().mode === "mock"));
  const keywords = await trackedKeywords(clientId);
  await Promise.all(readable.map(async (l) => {
    await Promise.all([
      syncProfile(l), syncMetrics(l),
      l.reviews_checked_at ? null : syncLocationReviews(l.id).catch(quietly("first review read", l.id)),
    ]);
  }));
  const locs = await managed(clientId, locationId);
  const api = (l: any) => (l.is_mock ? sampleRankApi : ranks);
  await Promise.all(locs.filter((l) => readable.some((r) => r.id === l.id) && l.place_id && api(l).enabled()).map((l) => syncRanks(l, keywords, api(l))));
  const ids = locs.map((l) => l.id);

  // Google's figures arrive a few days late. Counting back from the last day it has reported keeps the comparison fair.
  const until: string | null = (await query(
    `SELECT to_char(max(day), 'YYYY-MM-DD') AS d FROM location_daily_metrics
     WHERE location_id = ANY($1::uuid[]) AND impressions + calls + directions + website_clicks > 0 AND day >= current_date - 10`, [ids])).rows[0].d;
  const stored = (await query("SELECT 1 FROM location_daily_metrics WHERE location_id = ANY($1::uuid[]) LIMIT 1", [ids])).rowCount;
  const last = until ?? day(new Date(Date.now() - 86_400_000));
  const sum = async (back: number): Promise<Sums> => (await query(
    `SELECT COALESCE(sum(impressions),0)::int AS impressions, COALESCE(sum(calls),0)::int AS calls, COALESCE(sum(directions),0)::int AS directions, COALESCE(sum(website_clicks),0)::int AS website_clicks
     FROM location_daily_metrics WHERE location_id = ANY($1::uuid[]) AND day > $2::date - $3::int AND day <= $2::date - $4::int`, [ids, last, back + days, back])).rows[0];
  const error = locs.find((l) => l.metrics_error)?.metrics_error ?? null;
  const performance = !locs.length ? { status: "not_connected" as const }
    : !stored ? { status: error === "api_disabled" ? "not_set_up" as const : "unavailable" as const }
    : { status: "ok" as const, until: last, ...(await sum(0)), previous: await sum(days) };

  const found = (await query(
    "SELECT keyword, min(position) AS position, max(checked_at) AS checked_at FROM keyword_ranks WHERE location_id = ANY($1::uuid[]) AND keyword = ANY($2) GROUP BY keyword", [ids, keywords])).rows;
  const ranking = !locs.length ? { status: "not_connected" as const }
    : !locs.some((l) => api(l).enabled()) ? { status: "not_set_up" as const }
    : !keywords.length ? { status: "no_keywords" as const }
    : !found.length ? { status: "unavailable" as const }
    : {
      status: "ok" as const,
      best: found.reduce((a: number | null, r) => (r.position != null && (a == null || r.position < a) ? r.position : a), null),
      keywords: found.sort((a, b) => (a.position ?? 999) - (b.position ?? 999) || a.keyword.localeCompare(b.keyword)),
    };
  return { days, performance, ranking, includes_mock_data: locs.some((l) => l.is_mock), first_reviews_read: readable.some((l) => !l.reviews_checked_at) };
}
