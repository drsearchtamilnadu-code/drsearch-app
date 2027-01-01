import { pool, query } from "../db.js";
import { getProvider } from "../google/index.js";
import type { GbpService } from "../google/provider.js";
import { withGoogle } from "./googleAuth.js";
import { getSettings } from "./reviews.js";
import { HttpError } from "../lib/http.js";
import { audit } from "../lib/audit.js";
import { recordUsage } from "../ai/reviewReply.js";
import { checkPost, cleanKeywords, cleanServices, type BusinessFacts, type ContentAi } from "../ai/content.js";

/** A managed location with its Google account, or a clear error. */
export async function managedLocation(locationId: string) {
  const { rows } = await query(
    `SELECT l.*, g.google_account_name FROM business_locations l LEFT JOIN google_accounts g ON g.id=l.google_account_id WHERE l.id=$1`, [locationId]);
  const loc = rows[0];
  if (!loc) throw new HttpError(404, "Not found");
  if (!loc.is_managed) throw new HttpError(409, "This location is not selected for management");
  if (!loc.google_account_id) throw new HttpError(409, "This location is not connected to Google. Please reconnect Google.");
  return loc;
}

/** Everything Claude may use about a business. Only facts the business gave us or Google holds. */
export async function businessFacts(clientId: string, locationId?: string): Promise<BusinessFacts> {
  const c = (await query("SELECT * FROM clients WHERE id=$1", [clientId])).rows[0];
  const svc = await query(
    `SELECT DISTINCT s.display_name FROM location_services s JOIN business_locations l ON l.id=s.location_id
     WHERE l.client_id=$1 AND l.is_managed AND ($2::uuid IS NULL OR l.id=$2) LIMIT 60`, [clientId, locationId ?? null]);
  const kw = await query("SELECT keyword FROM keyword_suggestions WHERE client_id=$1 AND selected ORDER BY keyword LIMIT 30", [clientId]);
  const loc = locationId ? (await query("SELECT category, address FROM business_locations WHERE id=$1", [locationId])).rows[0] : null;
  return {
    businessName: c.business_name, category: loc?.category ?? c.business_category, city: loc?.address ?? c.city,
    description: c.description, website: c.website,
    services: svc.rows.map((r) => r.display_name), keywords: kw.rows.map((r) => r.keyword),
  };
}

// ======================= Posts =======================

export async function aiDraftPost(ai: ContentAi, clientId: string, actorId: string, p: { locationId: string; topicType: "STANDARD" | "EVENT" | "OFFER"; brief: string }) {
  const loc = await managedLocation(p.locationId);
  if (loc.client_id !== clientId) throw new HttpError(404, "Not found");
  const s = await getSettings(clientId);
  const { draft, inputTokens, outputTokens } = await ai.draftPost(await businessFacts(clientId, p.locationId),
    { topicType: p.topicType, brief: p.brief, language: s.language, tone: s.tone, restrictedPhrases: s.restricted_phrases });
  await recordUsage(clientId, "post_draft", inputTokens, outputTokens);
  const reason = checkPost(draft, p.brief, s.restricted_phrases);
  // Buttons other than Call need a link: use the business website, or fall back to a Call button.
  const website = (await query("SELECT website FROM clients WHERE id=$1", [clientId])).rows[0]?.website as string | null;
  let cta: string | null = draft.cta_type === "NONE" ? null : draft.cta_type;
  const ctaUrl = cta && cta !== "CALL" && website?.startsWith("https://") ? website : null;
  if (cta && cta !== "CALL" && !ctaUrl) cta = "CALL";
  const { rows } = await query(
    `INSERT INTO posts(client_id, location_id, topic_type, summary, cta_type, event_title, offer_terms, brief, needs_review_reason, source, created_by, is_mock, cta_url)
     VALUES ($1,$2,$3,$4,$5,NULLIF($6,''),NULLIF($7,''),$8,$9,'ai',$10,$11,$12) RETURNING *`,
    [clientId, p.locationId, p.topicType, draft.summary.slice(0, 1500) || "(empty draft)", cta,
      p.topicType === "EVENT" ? draft.event_title.slice(0, 58) : "", p.topicType === "OFFER" ? draft.offer_terms.slice(0, 1000) : "",
      p.brief, reason, actorId, loc.is_mock, ctaUrl]);
  await audit(actorId, "post_ai_drafted", "post", rows[0].id, { reason });
  return { ...rows[0], image_idea: draft.image_idea };
}

/** Rules every post must meet before it can be scheduled or published, whoever wrote it. */
export function validateForPublish(p: any) {
  if (p.topic_type === "EVENT" || p.topic_type === "OFFER") {
    if (!p.event_title) throw new HttpError(400, `${p.topic_type === "EVENT" ? "Event" : "Offer"} posts need a title`);
    if (!p.event_start || !p.event_end) throw new HttpError(400, "Add a start and end date");
    if (new Date(p.event_end) < new Date(p.event_start)) throw new HttpError(400, "End date must be after the start date");
  }
  if (p.cta_type && p.cta_type !== "CALL" && !p.cta_url) throw new HttpError(400, "Add a link for the button, or remove the button");
}

/** Publish one post to Google now. Safe to call from the scheduler: the row is locked while it is sent. */
export async function publishPost(postId: string, actorId: string | null) {
  // Sample (mock) locations can't be published to real Google once the server uses real data.
  if (getProvider().mode === "live") {
    const mock = (await query("SELECT l.is_mock FROM posts p JOIN business_locations l ON l.id=p.location_id WHERE p.id=$1", [postId])).rows[0]?.is_mock;
    if (mock) throw new HttpError(409, "This post belongs to a sample location. Connect your real Google Business Profile first.");
  }
  const client = await pool.connect();
  let post: any;
  try {
    await client.query("BEGIN");
    post = (await client.query("SELECT * FROM posts WHERE id=$1 FOR UPDATE", [postId])).rows[0];
    if (!post) throw new HttpError(404, "Not found");
    if (post.status === "published") throw new HttpError(409, "Already published");
    if (post.status === "publishing") throw new HttpError(409, "Already being published");
    await client.query("UPDATE posts SET status='publishing', updated_at=now() WHERE id=$1", [postId]);
    await client.query("COMMIT");
  } catch (e) { await client.query("ROLLBACK"); throw e; } finally { client.release(); }

  try {
    const loc = await managedLocation(post.location_id);
    const local = (d: Date) => new Date(d.getTime() + 5.5 * 3600_000).toISOString().slice(0, 16); // IST wall time for Google
    const out = await withGoogle(loc.google_account_id, (t) => getProvider().createPost(t, loc.google_account_name, loc.google_location_name, {
      topicType: post.topic_type, summary: post.summary, languageCode: "en",
      cta: post.cta_type ? { type: post.cta_type, url: post.cta_url ?? undefined } : undefined,
      event: post.event_title && post.event_start ? { title: post.event_title, start: local(new Date(post.event_start)), end: local(new Date(post.event_end)) } : undefined,
      offer: post.topic_type === "OFFER" ? { couponCode: post.offer_coupon ?? undefined, terms: post.offer_terms ?? undefined } : undefined,
      mediaUrl: post.media_url ?? undefined,
    }));
    const { rows } = await query(
      `UPDATE posts SET status='published', published_at=now(), google_post_name=$2, search_url=$3, error=NULL, published_by=COALESCE($4, published_by), updated_at=now()
       WHERE id=$1 RETURNING *`, [postId, out.name, out.searchUrl ?? null, actorId]);
    await audit(actorId, "post_published", "post", postId);
    return rows[0];
  } catch (e: any) {
    await query("UPDATE posts SET status='failed', error=$2, updated_at=now() WHERE id=$1", [postId, String(e.message).slice(0, 500)]);
    await audit(actorId, "post_failed", "post", postId, { error: String(e.message).slice(0, 200) });
    throw e;
  }
}

/** Scheduler tick: publishes every post whose time has come. publishPost's row lock makes sure each post is sent once. */
export async function runDuePosts(now = new Date()) {
  const { rows } = await query(
    `SELECT p.id FROM posts p JOIN business_locations l ON l.id=p.location_id
     WHERE p.status='scheduled' AND p.scheduled_at <= $1 AND NOT (l.is_mock AND $2) ORDER BY p.scheduled_at LIMIT 20`, [now, getProvider().mode === "live"]);
  let published = 0, failed = 0;
  for (const r of rows) {
    try { await publishPost(r.id, null); published++; } catch { failed++; }
  }
  return { published, failed };
}

// ======================= Keywords =======================

export async function suggestKeywords(ai: ContentAi, clientId: string, actorId: string) {
  const reviews = await query(
    `SELECT r.comment FROM business_reviews r JOIN business_locations l ON l.id=r.location_id
     WHERE l.client_id=$1 AND l.is_managed AND r.comment IS NOT NULL ORDER BY r.review_time DESC LIMIT 30`, [clientId]);
  const { list, inputTokens, outputTokens } = await ai.suggestKeywords(await businessFacts(clientId), reviews.rows.map((r) => String(r.comment).slice(0, 200)));
  await recordUsage(clientId, "keywords", inputTokens, outputTokens);
  let added = 0;
  for (const k of cleanKeywords(list.keywords).slice(0, 25)) {
    const res = await query(
      `INSERT INTO keyword_suggestions(client_id, keyword, kind, placement, reason) VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (client_id, lower(keyword)) DO NOTHING`, [clientId, k.keyword, k.kind, k.placement, k.reason.slice(0, 300)]);
    added += res.rowCount ?? 0;
  }
  await audit(actorId, "keywords_suggested", "client", clientId, { added });
  return { added };
}

// ======================= Services =======================

/** Reads the Services section from Google and refreshes our copy. */
export async function loadServices(locationId: string) {
  const loc = await managedLocation(locationId);
  const sec = await withGoogle(loc.google_account_id, (t) => getProvider().getServices(t, loc.google_location_name));
  const c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("DELETE FROM location_services WHERE location_id=$1", [locationId]);
    for (const [i, s] of sec.services.entries())
      await c.query("INSERT INTO location_services(location_id, display_name, description, service_type_id, category, position) VALUES ($1,$2,$3,$4,$5,$6)",
        [locationId, s.displayName, s.description ?? null, s.serviceTypeId ?? null, s.category ?? null, i]);
    await c.query("UPDATE business_locations SET primary_category_name=$2, services_synced_at=now() WHERE id=$1", [locationId, sec.primaryCategory?.name ?? null]);
    await c.query("COMMIT");
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
  return { location_id: locationId, is_mock: loc.is_mock, primaryCategory: sec.primaryCategory ?? null, additionalCategories: sec.additionalCategories, services: sec.services };
}

export async function suggestServices(ai: ContentAi, locationId: string, actorId: string) {
  const current = await loadServices(locationId);
  const loc = await managedLocation(locationId);
  const existing = current.services.map((s) => s.displayName);
  const { ideas, inputTokens, outputTokens } = await ai.suggestServices(await businessFacts(loc.client_id, locationId), existing);
  await recordUsage(loc.client_id, "services", inputTokens, outputTokens);
  await audit(actorId, "services_suggested", "location", locationId);
  return { suggestions: cleanServices(ideas.services, existing).slice(0, 8) };
}

/** Replaces the Services section on Google with the given list, then reads it back. */
export async function saveServices(locationId: string, actorId: string, list: { displayName: string; description?: string; serviceTypeId?: string | null }[]) {
  const loc = await managedLocation(locationId);
  const current = await withGoogle(loc.google_account_id, (t) => getProvider().getServices(t, loc.google_location_name));
  const category = current.primaryCategory?.name;
  if (!category && list.some((s) => !s.serviceTypeId)) throw new HttpError(409, "This location has no primary category on Google, so custom services cannot be added yet");
  const items: GbpService[] = list.map((s) => s.serviceTypeId
    ? { displayName: s.displayName, serviceTypeId: s.serviceTypeId, description: s.description }
    : { displayName: s.displayName, description: s.description, category });
  await withGoogle(loc.google_account_id, (t) => getProvider().updateServices(t, loc.google_location_name, items));
  await audit(actorId, "services_updated", "location", locationId, { count: items.length });
  return loadServices(locationId);
}
