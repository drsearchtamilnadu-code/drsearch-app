import { Router } from "express";
import { z } from "zod";
import jwt from "jsonwebtoken";
import { query } from "../db.js";
import { requireAuth, requireRole } from "../auth/auth.js";
import { accessibleClientIds, assertClientAccess, clientIdForLocation, clientIdForReview } from "../auth/access.js";
import { getProvider } from "../google/index.js";
import { config } from "../config.js";
import { decrypt } from "../lib/crypto.js";
import { saveTokens, withGoogle } from "../services/googleAuth.js";
import { GoogleApiError, type GbpTokens } from "../google/provider.js";
import { audit } from "../lib/audit.js";
import { HttpError } from "../lib/http.js";
import { draftReply, getSettings, publishReply, syncLocationReviews } from "../services/reviews.js";
import { currentSubscription, paymentHistory } from "../services/billing.js";
import { paymentsEnabled } from "../services/razorpay.js";
import { canHaveIntro } from "../services/pricing.js";
import type { AiClient } from "../ai/reviewReply.js";
import { requirePlan } from "../services/signup.js";

export function clientsRouter(ai: AiClient) {
  const r = Router();
  r.use(requireAuth, requirePlan);

  r.get("/clients", async (req, res) => {
    const ids = await accessibleClientIds(req.user!);
    const { rows } = await query("SELECT * FROM clients WHERE id = ANY($1::uuid[]) ORDER BY business_name", [ids]);
    res.json(rows);
  });

  /** Home dashboard. ?days=7|30|90 and optional ?location=<id>. All numbers are internal statistics. */
  r.get("/clients/:id/dashboard", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const q = z.object({ days: z.coerce.number().int().min(1).max(365).default(30), location: z.string().uuid().optional() }).parse(req.query);
    const { rows } = await query(
      `WITH locs AS (SELECT id FROM business_locations WHERE client_id=$1 AND is_managed AND ($3::uuid IS NULL OR id=$3)),
            rv AS (SELECT r.* FROM business_reviews r WHERE r.location_id IN (SELECT id FROM locs))
       SELECT
        (SELECT count(*) FROM locs)::int AS locations,
        (SELECT count(*) FROM rv WHERE review_time > now() - make_interval(days => $2))::int AS reviews_in_period,
        (SELECT count(*) FROM rv)::int AS total_reviews,
        (SELECT count(*) FROM rv WHERE reply_status='pending')::int AS new_reviews,
        (SELECT count(*) FROM rv WHERE reply_status='published')::int AS replied,
        (SELECT count(*) FROM rv WHERE reply_status='awaiting_approval')::int AS awaiting_approval,
        (SELECT count(*) FROM rv WHERE star_rating<=2)::int AS negative,
        (SELECT round(avg(star_rating)::numeric, 2) FROM rv) AS average_rating,
        (SELECT count(*) FROM review_replies rr JOIN rv ON rv.id=rr.review_id WHERE rr.source='ai' AND rr.created_at > now() - make_interval(days => $2))::int AS ai_replies,
        (SELECT count(*) FROM posts p WHERE p.location_id IN (SELECT id FROM locs) AND p.status='scheduled')::int AS scheduled_posts,
        (SELECT count(*) FROM posts p WHERE p.location_id IN (SELECT id FROM locs) AND p.status='published' AND p.published_at > now() - make_interval(days => $2))::int AS published_posts,
        (SELECT bool_or(is_mock) FROM rv) AS includes_mock_data`,
      [id, q.days, q.location ?? null]);
    res.json({ ...rows[0], days: q.days, subscription: await currentSubscription(id) });
  });

  // ---- Business information ----
  r.get("/clients/:id/business", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const { rows } = await query("SELECT id, business_name, business_category, city, phone, website, description FROM clients WHERE id=$1", [id]);
    res.json(rows[0]);
  });

  r.put("/clients/:id/business", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const b = z.object({
      business_name: z.string().trim().min(2).max(120), business_category: z.string().trim().max(80).default(""),
      city: z.string().trim().max(80).default(""), phone: z.string().trim().max(20).regex(/^[+\d\s-]*$/, "Phone can contain digits, spaces, + and - only").default(""),
      website: z.string().trim().max(200).refine((v) => v === "" || /^https?:\/\/\S+\.\S+/.test(v), "Website must start with http:// or https://").default(""),
      description: z.string().trim().max(750).default(""),
    }).parse(req.body);
    const { rows } = await query(
      `UPDATE clients SET business_name=$2, business_category=NULLIF($3,''), city=NULLIF($4,''), phone=NULLIF($5,''), website=NULLIF($6,''), description=NULLIF($7,'')
       WHERE id=$1 RETURNING id, business_name, business_category, city, phone, website, description`,
      [id, b.business_name, b.business_category, b.city, b.phone, b.website, b.description]);
    await audit(req.user!.id, "business_info_updated", "client", id);
    res.json(rows[0]);
  });

  // ---- Plans and subscription (paid on the web page in routes/pay.ts; nothing activates without a payment Razorpay confirms) ----
  r.get("/plans", async (req, res) => {
    const { rows } = await query("SELECT code, name, monthly_price_inr, annual_price_inr, intro_price_inr, location_limit, features FROM subscription_plans WHERE active ORDER BY sort");
    const intro = !req.user!.clientId || await canHaveIntro(req.user!.clientId);
    res.json(rows.map((p) => ({ ...p, intro_price_inr: intro ? p.intro_price_inr : null })));
  });

  r.get("/clients/:id/subscription", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    res.json({ subscription: await currentSubscription(id), invoices: [], payments: await paymentHistory(id), paymentsEnabled: paymentsEnabled() });
  });

  r.get("/clients/:id/locations", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const { rows } = await query("SELECT * FROM business_locations WHERE client_id=$1 ORDER BY title", [id]);
    res.json(rows);
  });

  // ---- Google connection (client connects their own account) ----
  r.post("/google/connect", requireRole("client"), async (req, res) => {
    const provider = getProvider();
    if (provider.mode === "mock") {
      // Mock mode: simulate consent. Locations are then picked exactly as in live mode.
      await importAccounts(req.user!.clientId!, req.user!.id, "mock", null);
      return res.json({ mode: "mock", connected: true });
    }
    // The test app has its own link scheme, so Google's page returns to the app that opened it.
    const scheme = req.body?.scheme === "drsearchtest" ? "drsearchtest" : "drsearch";
    const state = jwt.sign({ uid: req.user!.id, cid: req.user!.clientId, purpose: "gbp_oauth", scheme }, config.jwtSecret, { expiresIn: "10m" });
    res.json({ mode: "live", authUrl: provider.authUrl(state) });
  });

  r.get("/clients/:id/google/accounts", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const { rows } = await query(
      `SELECT g.id, g.display_name, g.status, g.is_mock, g.status_changed_at,
        (SELECT count(*) FROM business_locations l WHERE l.google_account_id=g.id AND l.is_managed)::int AS managed_locations
       FROM google_accounts g WHERE g.client_id=$1 ORDER BY g.created_at`, [id]);
    res.json(rows);
  });

  /** Locations Google says this client can manage, with which ones are already selected. */
  r.get("/google/available-locations", requireRole("client"), async (req, res) => {
    const cid = req.user!.clientId!;
    const accounts = (await query("SELECT * FROM google_accounts WHERE client_id=$1 AND status='connected' AND is_mock=$2", [cid, getProvider().mode === "mock"])).rows;
    const managed = new Set((await query("SELECT google_location_name FROM business_locations WHERE client_id=$1 AND is_managed", [cid])).rows.map((x) => x.google_location_name));
    const out = [];
    for (const a of accounts) {
      const locs = await withGoogle(a.id, (t) => getProvider().listLocations(t, a.google_account_name));
      out.push({ accountId: a.id, accountName: a.display_name, isMock: a.is_mock,
        locations: locs.map((l) => ({ ...l, selected: managed.has(l.name) })) });
    }
    res.json(out);
  });

  /** Save the client's choice. Names are re-checked against Google so a client cannot claim someone else's location. */
  r.put("/google/locations", requireRole("client"), async (req, res) => {
    const { selected } = z.object({ selected: z.array(z.string().max(200)).max(200) }).parse(req.body);
    const cid = req.user!.clientId!;
    const want = new Set(selected);
    const accounts = (await query("SELECT * FROM google_accounts WHERE client_id=$1 AND status='connected' AND is_mock=$2", [cid, getProvider().mode === "mock"])).rows;
    let count = 0;
    const allowed = new Set<string>();
    for (const a of accounts) {
      for (const l of await withGoogle(a.id, (t) => getProvider().listLocations(t, a.google_account_name))) {
        allowed.add(l.name);
        const on = want.has(l.name);
        await query(
          `INSERT INTO business_locations(client_id, google_account_id, google_location_name, title, category, address, is_mock, is_managed)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
           ON CONFLICT (client_id, google_location_name) DO UPDATE SET google_account_id=$2, title=$4, category=$5, address=$6, is_managed=$8`,
          [cid, a.id, l.name, l.title, l.category ?? null, l.address ?? null, a.is_mock, on]);
        if (on) count++;
      }
    }
    const unknown = selected.filter((n) => !allowed.has(n));
    if (unknown.length) throw new HttpError(400, "Some locations are not available on your connected Google accounts");
    // TODO(billing phase): enforce the plan's location limit here.
    await audit(req.user!.id, "locations_selected", "client", cid, { count });
    res.json({ managed: count });
  });

  /** Disconnect: revoke Google's grant, then delete tokens, accounts, locations and their synced Google data. */
  r.post("/google/disconnect", requireRole("client"), async (req, res) => {
    const cid = req.user!.clientId!;
    const { rows } = await query(
      "SELECT t.refresh_token_enc FROM oauth_tokens t JOIN google_accounts g ON g.id=t.google_account_id WHERE g.client_id=$1", [cid]);
    for (const t of rows) if (t.refresh_token_enc) await getProvider().revoke(decrypt(t.refresh_token_enc)).catch(() => {});
    await query("DELETE FROM business_locations WHERE client_id=$1", [cid]);
    await query("DELETE FROM google_accounts WHERE client_id=$1", [cid]);
    await audit(req.user!.id, "google_disconnected", "client", cid);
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
       WHERE l.client_id=$1 AND l.is_managed
         AND ($2::text IS NULL OR ($2='negative' AND r.star_rating<=2) OR ($2='pending' AND r.reply_status IN ('pending','awaiting_approval','draft')) OR r.reply_status=$2)
       ORDER BY r.review_time DESC LIMIT 200`, [id, status === "replied" ? "published" : status]);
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

/** Upsert the Google accounts visible to a token. Locations are chosen separately by the client. */
export async function importAccounts(clientId: string, actorId: string, accessToken: string, tokens: GbpTokens | null) {
  const provider = getProvider();
  const accounts = await provider.listAccounts(accessToken);
  if (provider.mode === "live") {
    // First real connection: remove this client's sample data so it never mixes with real reviews.
    await query("DELETE FROM business_locations WHERE client_id=$1 AND is_mock", [clientId]);
    await query("DELETE FROM google_accounts WHERE client_id=$1 AND is_mock", [clientId]);
  }
  for (const a of accounts) {
    const g = await query(
      `INSERT INTO google_accounts(client_id, google_account_name, display_name, is_mock) VALUES ($1,$2,$3,$4)
       ON CONFLICT (client_id, google_account_name) DO UPDATE SET status='connected', display_name=$3, last_error=NULL, status_changed_at=now()
       RETURNING id`,
      [clientId, a.name, a.displayName, provider.mode === "mock"]);
    if (tokens) await saveTokens(g.rows[0].id, tokens);
  }
  await audit(actorId, "google_connected", "client", clientId, { accounts: accounts.length, mode: provider.mode });
  return accounts.length;
}

/** Google OAuth callback (live mode). Public route; trust comes from the signed, short-lived state. */
export function oauthCallbackRouter() {
  const r = Router();
  r.get("/google/oauth/callback", async (req, res) => {
    let st: { uid: string; cid: string; purpose: string; scheme?: string } | null = null;
    try { st = jwt.verify(String(req.query.state), config.jwtSecret) as any; } catch { /* handled below */ }
    const back = `${st?.scheme === "drsearchtest" ? "drsearchtest" : "drsearch"}://google-connected`;
    if (typeof req.query.error === "string") return res.redirect(`${back}?error=${encodeURIComponent(req.query.error)}`);
    if (!st) throw new HttpError(400, "Link expired, please try again");
    const { code } = z.object({ code: z.string() }).parse(req.query);
    if (st.purpose !== "gbp_oauth") throw new HttpError(400, "Invalid link");
    try {
      const tokens = await getProvider().exchangeCode(code);
      if (!tokens.refreshToken) return res.redirect(`${back}?error=no_offline_access`);
      await importAccounts(st.cid, st.uid, tokens.accessToken, tokens);
    } catch (e) {
      if (!(e instanceof GoogleApiError)) throw e;
      console.error("Google connection failed", e.status, e.body.slice(0, 500));
      return res.redirect(`${back}?error=google_error`);
    }
    res.redirect(back); // back into the Android app, which opens the location picker
  });
  return r;
}
