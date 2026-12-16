import { Router } from "express";
import { z } from "zod";
import jwt from "jsonwebtoken";
import { query } from "../db.js";
import { requireAuth, requireRole } from "../auth/auth.js";
import { accessibleClientIds, assertClientAccess, clientIdForLocation, clientIdForReview } from "../auth/access.js";
import { getProvider } from "../google/index.js";
import { config } from "../config.js";
import { encrypt } from "../lib/crypto.js";
import { audit } from "../lib/audit.js";
import { HttpError } from "../lib/http.js";
import { draftReply, getSettings, publishReply, syncLocationReviews } from "../services/reviews.js";
import type { AiClient } from "../ai/reviewReply.js";

export function clientsRouter(ai: AiClient) {
  const r = Router();
  r.use(requireAuth);

  r.get("/clients", async (req, res) => {
    const ids = await accessibleClientIds(req.user!);
    const { rows } = await query("SELECT * FROM clients WHERE id = ANY($1::uuid[]) ORDER BY business_name", [ids]);
    res.json(rows);
  });

  r.get("/clients/:id/dashboard", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const { rows } = await query(
      `SELECT
        (SELECT count(*) FROM business_locations WHERE client_id=$1)::int AS locations,
        count(r.*)::int AS total_reviews,
        count(*) FILTER (WHERE r.reply_status='pending')::int AS new_reviews,
        count(*) FILTER (WHERE r.reply_status='published')::int AS replied,
        count(*) FILTER (WHERE r.reply_status='awaiting_approval')::int AS awaiting_approval,
        count(*) FILTER (WHERE r.star_rating<=2)::int AS negative,
        round(avg(r.star_rating)::numeric, 2) AS average_rating,
        bool_or(r.is_mock) AS includes_mock_data
       FROM business_reviews r JOIN business_locations l ON l.id=r.location_id WHERE l.client_id=$1`, [id]);
    res.json(rows[0]);
  });

  r.get("/clients/:id/locations", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const { rows } = await query("SELECT * FROM business_locations WHERE client_id=$1 ORDER BY title", [id]);
    res.json(rows);
  });

  // ---- Google connection (client connects their own account) ----
  r.post("/google/connect", requireRole("client"), async (req, res) => {
    const state = jwt.sign({ uid: req.user!.id, cid: req.user!.clientId }, config.jwtSecret, { expiresIn: "10m" });
    const provider = getProvider();
    if (provider.mode === "mock") {
      // Mock mode: simulate consent and import sample, clearly-labelled locations.
      const accounts = await provider.listAccounts("mock");
      for (const a of accounts) {
        const g = await query(
          `INSERT INTO google_accounts(client_id, google_account_name, display_name, is_mock) VALUES ($1,$2,$3,true)
           ON CONFLICT (client_id, google_account_name) DO UPDATE SET status='connected' RETURNING id`,
          [req.user!.clientId, a.name, a.displayName]);
        for (const l of await provider.listLocations("mock", a.name)) {
          await query(
            `INSERT INTO business_locations(client_id, google_account_id, google_location_name, title, category, address, is_mock)
             VALUES ($1,$2,$3,$4,$5,$6,true) ON CONFLICT (client_id, google_location_name) DO NOTHING`,
            [req.user!.clientId, g.rows[0].id, l.name, l.title, l.category ?? null, l.address ?? null]);
        }
      }
      await audit(req.user!.id, "google_connected_mock", "client", req.user!.clientId!);
      return res.json({ mode: "mock", connected: true });
    }
    res.json({ mode: "live", authUrl: provider.authUrl(state) });
  });

  r.post("/google/disconnect", requireRole("client"), async (req, res) => {
    await query("DELETE FROM google_accounts WHERE client_id=$1", [req.user!.clientId]); // cascades tokens
    await audit(req.user!.id, "google_disconnected", "client", req.user!.clientId!);
    res.json({ ok: true });
  });

  // ---- Reviews ----
  r.get("/clients/:id/reviews", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const status = typeof req.query.status === "string" ? req.query.status : null;
    const { rows } = await query(
      `SELECT r.*, l.title AS location_title,
        (SELECT row_to_json(x) FROM (SELECT id, reply_text, status, needs_review_reason, published_at FROM review_replies
          WHERE review_id=r.id ORDER BY created_at DESC LIMIT 1) x) AS latest_reply
       FROM business_reviews r JOIN business_locations l ON l.id=r.location_id
       WHERE l.client_id=$1 AND ($2::text IS NULL OR r.reply_status=$2) ORDER BY r.review_time DESC LIMIT 200`, [id, status]);
    res.json(rows);
  });

  r.post("/locations/:id/sync-reviews", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, await clientIdForLocation(id));
    res.json(await syncLocationReviews(id));
  });

  r.post("/reviews/:id/ai-reply", requireRole("super_admin", "employee"), async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, await clientIdForReview(id));
    res.json(await draftReply(id, ai, req.user!.id, false));
  });

  r.post("/replies/:id/publish", requireRole("super_admin", "employee"), async (req, res) => {
    const id = req.params.id as string;
    const { text } = z.object({ text: z.string().min(1).max(4000).optional() }).parse(req.body ?? {});
    const { rows } = await query("SELECT review_id FROM review_replies WHERE id=$1", [id]);
    if (!rows[0]) throw new HttpError(404, "Not found");
    await assertClientAccess(req.user!, await clientIdForReview(rows[0].review_id));
    res.json(await publishReply(id, req.user!.id, text));
  });

  // ---- Auto-reply settings ----
  r.get("/clients/:id/reply-settings", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    res.json(await getSettings(id));
  });

  const Settings = z.object({
    auto_reply: z.boolean(), reply_positive: z.boolean(), reply_neutral: z.boolean(), reply_negative: z.boolean(),
    language: z.enum(["en", "ta"]), tone: z.string().max(40), max_length: z.number().int().min(100).max(4000),
    business_instructions: z.string().max(2000), restricted_phrases: z.array(z.string().max(100)).max(50),
    approval_for_sensitive: z.boolean(),
  });

  r.put("/clients/:id/reply-settings", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const s = Settings.parse(req.body);
    if (!s.approval_for_sensitive && req.user!.role !== "super_admin") throw new HttpError(403, "Only an admin can turn off approval for sensitive reviews");
    const { rows } = await query(
      `INSERT INTO review_reply_settings(client_id, auto_reply, reply_positive, reply_neutral, reply_negative, language, tone, max_length,
         business_instructions, restricted_phrases, approval_for_sensitive)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)
       ON CONFLICT (client_id) DO UPDATE SET auto_reply=$2, reply_positive=$3, reply_neutral=$4, reply_negative=$5, language=$6, tone=$7,
         max_length=$8, business_instructions=$9, restricted_phrases=$10, approval_for_sensitive=$11, updated_at=now() RETURNING *`,
      [id, s.auto_reply, s.reply_positive, s.reply_neutral, s.reply_negative, s.language, s.tone, s.max_length,
        s.business_instructions, s.restricted_phrases, s.approval_for_sensitive]);
    await audit(req.user!.id, "reply_settings_updated", "client", id);
    res.json(rows[0]);
  });

  return r;
}

/** Google OAuth callback (live mode). Public route; trust comes from the signed state. */
export function oauthCallbackRouter() {
  const r = Router();
  r.get("/google/oauth/callback", async (req, res) => {
    const { code, state } = z.object({ code: z.string(), state: z.string() }).parse(req.query);
    let st: { uid: string; cid: string };
    try { st = jwt.verify(state, config.jwtSecret) as any; } catch { throw new HttpError(400, "Link expired, please try again"); }
    const provider = getProvider();
    const tokens = await provider.exchangeCode(code);
    if (!tokens.refreshToken) throw new HttpError(400, "Google did not return offline access; please reconnect");
    for (const a of await provider.listAccounts(tokens.accessToken)) {
      const g = await query(
        `INSERT INTO google_accounts(client_id, google_account_name, display_name) VALUES ($1,$2,$3)
         ON CONFLICT (client_id, google_account_name) DO UPDATE SET status='connected', display_name=$3 RETURNING id`,
        [st.cid, a.name, a.displayName]);
      await query(
        `INSERT INTO oauth_tokens(google_account_id, refresh_token_enc, access_token_enc, expires_at) VALUES ($1,$2,$3,$4)
         ON CONFLICT (google_account_id) DO UPDATE SET refresh_token_enc=$2, access_token_enc=$3, expires_at=$4, updated_at=now()`,
        [g.rows[0].id, encrypt(tokens.refreshToken), encrypt(tokens.accessToken), tokens.expiresAt]);
    }
    await audit(st.uid, "google_connected", "client", st.cid);
    res.redirect("drsearch://google-connected"); // deep link back into the Android app; location picking happens in-app
  });
  return r;
}
