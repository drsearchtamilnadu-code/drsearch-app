import { pool, query } from "../db.js";
import { getProvider } from "../google/index.js";
import { withGoogle } from "./googleAuth.js";
import { HttpError } from "../lib/http.js";
import { audit } from "../lib/audit.js";
import { qualityCheck, recordUsage, type AiClient, type ReplySettings } from "../ai/reviewReply.js";

const DEFAULT_SETTINGS = {
  auto_reply: false, reply_positive: true, reply_neutral: true, reply_negative: false,
  language: "en", tone: "friendly", max_length: 600, business_instructions: "",
  restricted_phrases: [] as string[], approval_for_sensitive: true,
};

export async function getSettings(clientId: string) {
  const { rows } = await query("SELECT * FROM review_reply_settings WHERE client_id=$1", [clientId]);
  return rows[0] ?? { client_id: clientId, ...DEFAULT_SETTINGS };
}

function requireAccount(id: string | null): string {
  if (!id) throw new HttpError(409, "This location is not connected to Google. Please reconnect Google.");
  return id;
}

/** Pull reviews for a location. Idempotent: existing reviews are not duplicated. */
export async function syncLocationReviews(locationId: string) {
  const { rows } = await query(
    `SELECT l.*, g.google_account_name FROM business_locations l LEFT JOIN google_accounts g ON g.id=l.google_account_id WHERE l.id=$1`, [locationId]);
  const loc = rows[0];
  if (!loc) throw new HttpError(404, "Not found");
  if (!loc.is_managed) throw new HttpError(409, "This location is not selected for management");
  const reviews = await withGoogle(requireAccount(loc.google_account_id),
    (token) => getProvider().listReviews(token, loc.google_account_name ?? "", loc.google_location_name));
  let added = 0;
  for (const r of reviews) {
    const res = await query(
      `INSERT INTO business_reviews(location_id, google_review_name, reviewer_name, star_rating, comment, review_time, reply_status, is_mock)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT (location_id, google_review_name) DO NOTHING`,
      [locationId, r.name, r.reviewerName ?? null, r.starRating, r.comment ?? null, r.createTime,
        r.replyComment ? "published" : "pending", loc.is_mock]);
    added += res.rowCount ?? 0;
    // Answered directly on Google since the last sync: stop offering a reply that would overwrite it.
    if (!res.rowCount && r.replyComment) await query(
      "UPDATE business_reviews SET reply_status='published' WHERE location_id=$1 AND google_review_name=$2 AND reply_status<>'published'",
      [locationId, r.name]);
  }
  await query("UPDATE business_locations SET reviews_checked_at=now() WHERE id=$1", [locationId]);
  return { fetched: reviews.length, added };
}

export const REVIEW_CHECK_HOURS = 3;

/**
 * Regular review check: reads new reviews for selected real locations not checked in the last 3 hours.
 * It only stores reviews. It never drafts or publishes a reply, whatever the client's auto-reply settings are.
 * Each location is claimed before the call to Google, so overlapping runs don't repeat it and one that
 * keeps failing waits its turn like the rest. Clients whose plan is not running, and accounts that must be
 * reconnected, are skipped.
 */
export async function syncDueReviews(limit = 10) {
  const { rows } = await query(
    `UPDATE business_locations SET reviews_checked_at=now() WHERE id IN (
       SELECT l.id FROM business_locations l
       JOIN google_accounts g ON g.id=l.google_account_id AND NOT g.is_mock AND g.status IN ('connected','api_error')
       JOIN clients c ON c.id=l.client_id AND c.status='active'
       WHERE l.is_managed AND NOT l.is_mock
         AND (l.reviews_checked_at IS NULL OR l.reviews_checked_at < now() - make_interval(hours => $2))
         AND (NOT c.requires_payment OR EXISTS (SELECT 1 FROM subscriptions s WHERE s.client_id=c.id AND s.status IN ('active','past_due')))
       ORDER BY l.reviews_checked_at NULLS FIRST LIMIT $1 FOR UPDATE OF l SKIP LOCKED)
     RETURNING id`, [limit, REVIEW_CHECK_HOURS]);
  let added = 0, failed = 0;
  for (const l of rows) {
    try { added += (await syncLocationReviews(l.id)).added; }
    catch (e) { failed++; console.error("review check", l.id, String((e as Error).message)); }
  }
  return { checked: rows.length, added, failed };
}

async function loadReview(reviewId: string) {
  const { rows } = await query(
    `SELECT r.*, l.client_id, l.google_account_id, l.is_mock AS loc_mock, c.business_name, c.business_category, c.city
     FROM business_reviews r JOIN business_locations l ON l.id=r.location_id JOIN clients c ON c.id=l.client_id WHERE r.id=$1`, [reviewId]);
  if (!rows[0]) throw new HttpError(404, "Not found");
  return rows[0];
}

/** Generate an AI draft; auto-publish only if the client enabled it and every check passes. */
export async function draftReply(reviewId: string, ai: AiClient, actorId: string | null, allowAutoPublish: boolean) {
  const review = await loadReview(reviewId);
  if (review.reply_status === "published") throw new HttpError(409, "Review already has a published reply");
  const s = await getSettings(review.client_id);
  const { draft, inputTokens, outputTokens } = await ai.generate(
    { businessName: review.business_name, category: review.business_category, city: review.city,
      reviewerName: review.reviewer_name, starRating: review.star_rating, comment: review.comment },
    s as ReplySettings);
  await recordUsage(review.client_id, "review_reply", inputTokens, outputTokens);

  const issue = qualityCheck(draft, s as ReplySettings, review.star_rating);
  const bucket = review.star_rating >= 4 ? "reply_positive" : review.star_rating === 3 ? "reply_neutral" : "reply_negative";
  const autoOk = allowAutoPublish && s.auto_reply && s[bucket] && !issue;

  const { rows } = await query(
    `INSERT INTO review_replies(review_id, reply_text, source, status, needs_review_reason, created_by)
     VALUES ($1,$2,'ai',$3,$4,$5) RETURNING *`,
    [reviewId, draft.reply, autoOk ? "draft" : "awaiting_approval", issue, actorId]);
  await query("UPDATE business_reviews SET reply_status=$2 WHERE id=$1", [reviewId, autoOk ? "draft" : "awaiting_approval"]);
  await audit(actorId, "ai_reply_drafted", "review", reviewId, { issue, autoOk });
  if (autoOk) return publishReply(rows[0].id, actorId);
  return rows[0];
}

/** Publish via the provider. The partial unique index guarantees one published reply per review. */
export async function publishReply(replyId: string, actorId: string | null, editedText?: string) {
  const { rows } = await query("SELECT * FROM review_replies WHERE id=$1", [replyId]);
  const reply = rows[0];
  if (!reply) throw new HttpError(404, "Not found");
  if (reply.status === "published") throw new HttpError(409, "Already published");
  const review = await loadReview(reply.review_id);
  if (review.reply_status === "published") throw new HttpError(409, "Review already has a published reply");
  const text = editedText ?? reply.reply_text;
  if (review.is_mock && getProvider().mode === "live") throw new HttpError(409, "This is a sample review. Connect your real Google Business Profile to reply to real reviews.");

  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    // Lock the review row so two publishers cannot race.
    await db.query("SELECT id FROM business_reviews WHERE id=$1 FOR UPDATE", [review.id]);
    let result;
    try {
      result = await withGoogle(requireAccount(review.google_account_id),
        (token) => getProvider().replyToReview(token, review.google_review_name, text));
    } catch (e) {
      await db.query("ROLLBACK");
      await query("UPDATE review_replies SET status='failed', api_response=$2 WHERE id=$1", [replyId, JSON.stringify({ error: String(e) })]);
      await query("UPDATE business_reviews SET reply_status='failed' WHERE id=$1", [review.id]);
      await audit(actorId, "reply_publish_failed", "review", review.id, { error: String(e) });
      throw e instanceof HttpError ? e : new HttpError(502, "Google rejected the reply; see the audit log");
    }
    const up = await db.query(
      "UPDATE review_replies SET status='published', reply_text=$2, published_at=now(), api_response=$3 WHERE id=$1 RETURNING *",
      [replyId, text, JSON.stringify(result.raw)]);
    await db.query("UPDATE business_reviews SET reply_status='published' WHERE id=$1", [review.id]);
    await db.query("COMMIT");
    await audit(actorId, "reply_published", "review", review.id, { replyId });
    return up.rows[0];
  } catch (e) {
    await db.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    db.release();
  }
}
