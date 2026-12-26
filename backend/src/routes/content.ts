import { Router } from "express";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth } from "../auth/auth.js";
import { requirePlan } from "../services/signup.js";
import { assertClientAccess, clientIdForLocation } from "../auth/access.js";
import { HttpError } from "../lib/http.js";
import { audit } from "../lib/audit.js";
import type { ContentAi } from "../ai/content.js";
import { aiDraftPost, loadServices, publishPost, saveServices, suggestKeywords, suggestServices, validateForPublish } from "../services/content.js";

const Topic = z.enum(["STANDARD", "EVENT", "OFFER"]);
const Cta = z.enum(["BOOK", "ORDER", "SHOP", "LEARN_MORE", "SIGN_UP", "CALL"]);
const PostFields = z.object({
  topic_type: Topic.optional(),
  summary: z.string().trim().min(1).max(1500).optional(),
  cta_type: Cta.nullable().optional(),
  cta_url: z.string().trim().max(500).refine((v) => v === "" || /^https:\/\/\S+\.\S+/.test(v), "Button link must start with https://").nullable().optional(),
  event_title: z.string().trim().max(58).nullable().optional(),
  event_start: z.string().datetime({ offset: true }).nullable().optional(),
  event_end: z.string().datetime({ offset: true }).nullable().optional(),
  offer_coupon: z.string().trim().max(58).nullable().optional(),
  offer_terms: z.string().trim().max(1000).nullable().optional(),
  media_url: z.string().trim().max(1000).refine((v) => v === "" || /^https:\/\/\S+/.test(v), "Photo link must start with https://").nullable().optional(),
});
const COLS = ["topic_type", "summary", "cta_type", "cta_url", "event_title", "event_start", "event_end", "offer_coupon", "offer_terms", "media_url"] as const;

async function postForUser(req: any, id: string) {
  const { rows } = await query("SELECT * FROM posts WHERE id=$1", [id]);
  if (!rows[0]) throw new HttpError(404, "Not found");
  await assertClientAccess(req.user!, rows[0].client_id);
  return rows[0];
}

/** Phase 5 and 6: AI posts with scheduling, keyword assistant, Services section editor. */
export function contentRouter(ai: ContentAi) {
  const r = Router();
  r.use(requireAuth, requirePlan);

  // ---------- Posts ----------
  r.get("/clients/:id/posts", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const status = z.enum(["all", "draft", "scheduled", "published", "failed", "approval"]).default("all").parse(req.query.status ?? "all");
    const { rows } = await query(
      `SELECT p.*, l.title AS location_title FROM posts p JOIN business_locations l ON l.id=p.location_id
       WHERE p.client_id=$1 AND ($2='all' OR ($2='approval' AND p.status='draft' AND p.needs_review_reason IS NOT NULL) OR p.status=$2)
       ORDER BY COALESCE(p.scheduled_at, p.created_at) DESC LIMIT 200`, [id, status]);
    res.json(rows);
  });

  r.post("/clients/:id/posts/ai-draft", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const b = z.object({ locationId: z.string().uuid(), topicType: Topic.default("STANDARD"), brief: z.string().trim().min(5).max(1000) }).parse(req.body);
    res.status(201).json(await aiDraftPost(ai, id, req.user!.id, b));
  });

  r.post("/clients/:id/posts", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const b = PostFields.extend({ locationId: z.string().uuid(), summary: z.string().trim().min(1).max(1500) }).parse(req.body);
    if ((await clientIdForLocation(b.locationId)) !== id) throw new HttpError(404, "Not found");
    const loc = (await query("SELECT is_mock FROM business_locations WHERE id=$1", [b.locationId])).rows[0];
    const { rows } = await query(
      `INSERT INTO posts(client_id, location_id, topic_type, summary, cta_type, cta_url, event_title, event_start, event_end, offer_coupon, offer_terms, media_url, source, created_by, is_mock)
       VALUES ($1,$2,$3,$4,$5,NULLIF($6,''),$7,$8,$9,$10,$11,NULLIF($12,''),'manual',$13,$14) RETURNING *`,
      [id, b.locationId, b.topic_type ?? "STANDARD", b.summary, b.cta_type ?? null, b.cta_url ?? "", b.event_title ?? null, b.event_start ?? null, b.event_end ?? null,
        b.offer_coupon ?? null, b.offer_terms ?? null, b.media_url ?? "", req.user!.id, loc.is_mock]);
    await audit(req.user!.id, "post_created", "post", rows[0].id);
    res.status(201).json(rows[0]);
  });

  /** Edit a draft, scheduled or failed post. A person editing an AI draft clears its review flag. */
  r.put("/posts/:id", async (req, res) => {
    const p = await postForUser(req, req.params.id as string);
    if (p.status === "published" || p.status === "publishing") throw new HttpError(409, "Published posts cannot be edited here");
    const b = PostFields.parse(req.body);
    const set = COLS.filter((c) => b[c] !== undefined);
    if (!set.length) return res.json(p);
    const vals = set.map((c) => (b[c] === "" ? null : b[c]));
    const { rows } = await query(
      `UPDATE posts SET ${set.map((c, i) => `${c}=$${i + 2}`).join(", ")}, needs_review_reason=NULL, updated_at=now() WHERE id=$1 RETURNING *`,
      [p.id, ...vals]);
    await audit(req.user!.id, "post_edited", "post", p.id);
    res.json(rows[0]);
  });

  /**
   * Publish now, or schedule for later. A post the AI flagged needs { approve: true }: the person confirms
   * they have read it. Scheduled posts are sent by the server's scheduler at that time.
   */
  r.post("/posts/:id/publish", async (req, res) => {
    const p = await postForUser(req, req.params.id as string);
    const b = z.object({ scheduledAt: z.string().datetime({ offset: true }).optional(), approve: z.boolean().default(false) }).parse(req.body ?? {});
    if (p.status === "published" || p.status === "publishing") throw new HttpError(409, "Already published");
    if (p.needs_review_reason && !b.approve) throw new HttpError(409, `Please review this post first: ${p.needs_review_reason}`);
    validateForPublish(p);
    if (b.scheduledAt && new Date(b.scheduledAt).getTime() > Date.now() + 60_000) {
      const { rows } = await query(
        "UPDATE posts SET status='scheduled', scheduled_at=$2, needs_review_reason=NULL, error=NULL, published_by=$3, updated_at=now() WHERE id=$1 RETURNING *",
        [p.id, b.scheduledAt, req.user!.id]);
      await audit(req.user!.id, "post_scheduled", "post", p.id, { at: b.scheduledAt });
      return res.json(rows[0]);
    }
    await query("UPDATE posts SET needs_review_reason=NULL WHERE id=$1", [p.id]);
    res.json(await publishPost(p.id, req.user!.id));
  });

  /** Stop a scheduled post: it goes back to draft. */
  r.post("/posts/:id/unschedule", async (req, res) => {
    const p = await postForUser(req, req.params.id as string);
    if (p.status !== "scheduled") throw new HttpError(409, "This post is not scheduled");
    const { rows } = await query("UPDATE posts SET status='draft', scheduled_at=NULL, updated_at=now() WHERE id=$1 RETURNING *", [p.id]);
    await audit(req.user!.id, "post_unscheduled", "post", p.id);
    res.json(rows[0]);
  });

  r.delete("/posts/:id", async (req, res) => {
    const p = await postForUser(req, req.params.id as string);
    if (p.status === "published" || p.status === "publishing") throw new HttpError(409, "Published posts are managed on Google");
    await query("DELETE FROM posts WHERE id=$1", [p.id]);
    await audit(req.user!.id, "post_deleted", "post", p.id);
    res.json({ ok: true });
  });

  // ---------- Keywords ----------
  r.get("/clients/:id/keywords", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const { rows } = await query("SELECT * FROM keyword_suggestions WHERE client_id=$1 ORDER BY selected DESC, kind, keyword", [id]);
    res.json(rows);
  });

  r.post("/clients/:id/keywords/suggest", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    await suggestKeywords(ai, id, req.user!.id);
    const { rows } = await query("SELECT * FROM keyword_suggestions WHERE client_id=$1 ORDER BY selected DESC, kind, keyword", [id]);
    res.json(rows);
  });

  /** Save which keywords the business confirms are true for it. Only selected keywords are used by the AI. */
  r.put("/clients/:id/keywords", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const { selected, add } = z.object({
      selected: z.array(z.string().uuid()).max(200),
      add: z.array(z.string().trim().toLowerCase().min(2).max(60)).max(20).default([]),
    }).parse(req.body);
    await query("UPDATE keyword_suggestions SET selected = (id = ANY($2::uuid[])) WHERE client_id=$1", [id, selected]);
    for (const k of add)
      await query(`INSERT INTO keyword_suggestions(client_id, keyword, kind, placement, reason, selected) VALUES ($1,$2,'service','description','Added by you',true)
                   ON CONFLICT (client_id, lower(keyword)) DO UPDATE SET selected=true`, [id, k]);
    await audit(req.user!.id, "keywords_saved", "client", id, { selected: selected.length, added: add.length });
    const { rows } = await query("SELECT * FROM keyword_suggestions WHERE client_id=$1 ORDER BY selected DESC, kind, keyword", [id]);
    res.json(rows);
  });

  // ---------- Services section ----------
  r.get("/locations/:id/services", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, await clientIdForLocation(id));
    res.json(await loadServices(id));
  });

  r.post("/locations/:id/services/suggest", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, await clientIdForLocation(id));
    res.json(await suggestServices(ai, id, req.user!.id));
  });

  r.put("/locations/:id/services", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, await clientIdForLocation(id));
    const { services } = z.object({
      services: z.array(z.object({
        displayName: z.string().trim().min(2).max(120),
        description: z.string().trim().max(300).optional(),
        serviceTypeId: z.string().max(200).nullable().optional(),
      })).max(100),
    }).parse(req.body);
    const names = services.map((s) => s.displayName.toLowerCase());
    if (new Set(names).size !== names.length) throw new HttpError(400, "Each service can only be listed once");
    res.json(await saveServices(id, req.user!.id, services));
  });

  return r;
}
