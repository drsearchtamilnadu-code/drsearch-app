import { Router } from "express";
import { z } from "zod";
import jwt from "jsonwebtoken";
import { pool, query } from "../db.js";
import { requireAuth, requireRole } from "../auth/auth.js";
import { accessibleClientIds, assertClientAccess, clientIdForLocation, clientIdForReview } from "../auth/access.js";
import { getProvider } from "../google/index.js";
import { config } from "../config.js";
import { decrypt } from "../lib/crypto.js";
import { saveTokens, withGoogle } from "../services/googleAuth.js";
import { GoogleApiError, type GbpLocation, type GbpTokens } from "../google/provider.js";
import { audit } from "../lib/audit.js";
import { HttpError } from "../lib/http.js";
import { draftReply, getSettings, publishReply, syncLocationReviews } from "../services/reviews.js";
import { currentSubscription, paymentHistory } from "../services/billing.js";
import { paymentsEnabled } from "../services/razorpay.js";
import { canHaveIntro } from "../services/pricing.js";
import type { AiClient } from "../ai/reviewReply.js";
import { requirePlan } from "../services/signup.js";
import { NOT_VERIFIED, ONE_PROFILE, planProfiles, profilesElsewhere } from "../services/businesses.js";
import { clientInsights } from "../services/insights.js";
import type { RankApi } from "../google/ranking.js";

export function clientsRouter(ai: AiClient, ranks?: RankApi) {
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

  /** Google's numbers for the Home dashboard. Separate from the one above because it may wait for Google. */
  r.get("/clients/:id/insights", async (req, res) => {
    const id = req.params.id as string;
    await assertClientAccess(req.user!, id);
    const q = z.object({ days: z.coerce.number().int().min(1).max(90).default(30), location: z.string().uuid().optional() }).parse(req.query);
    res.json(await clientInsights(id, q.days, q.location, ranks));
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
    const { rows } = await query("SELECT code, name, monthly_price_inr, annual_price_inr, intro_price_inr, intro_days, location_limit, features FROM subscription_plans WHERE active ORDER BY sort");
    const intro = !req.user!.clientId || await canHaveIntro(req.user!.clientId);
    res.json(rows.map(({ intro_price_inr, intro_days, ...p }) => {
      const offer = intro && intro_price_inr && intro_days;
      return { ...p, trial_price_inr: offer ? intro_price_inr : null, trial_days: offer ? intro_days : null };
    }));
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

  /**
   * Locations Google says this client can manage. `state`: selected = connected now, covered = on this plan but off,
   * free = can be chosen for this plan, other = in another of their businesses, needs_plan = needs a plan of its own.
   * Profiles Google has not verified are left out and only counted in `hidden`. One already in use stays, so a pause by Google can't make it vanish.
   */
  r.get("/google/available-locations", requireRole("client"), async (req, res) => {
    const cid = req.user!.clientId!;
    const accounts = (await query("SELECT * FROM google_accounts WHERE client_id=$1 AND status='connected' AND is_mock=$2", [cid, getProvider().mode === "mock"])).rows;
    const managed = new Set((await query("SELECT google_location_name FROM business_locations WHERE client_id=$1 AND is_managed", [cid])).rows.map((x) => x.google_location_name));
    const covered = await planProfiles(cid), elsewhere = await profilesElsewhere(req.user!);
    const state = (n: string) => managed.has(n) ? "selected" : covered.has(n) ? "covered" : elsewhere.has(n) ? "other" : covered.size ? "needs_plan" : "free";
    const out = [];
    for (const a of accounts) {
      const locs = await withGoogle(a.id, (t) => getProvider().listLocations(t, a.google_account_name));
      const shown = locs.filter((l) => l.verified || managed.has(l.name) || covered.has(l.name) || elsewhere.has(l.name));
      out.push({ accountId: a.id, accountName: a.display_name, isMock: a.is_mock, hidden: locs.length - shown.length,
        locations: shown.map((l) => ({ ...l, selected: managed.has(l.name), state: state(l.name), businessId: elsewhere.get(l.name) ?? null })) });
    }
    res.json(out);
  });

  /** Save the client's choice. Names are re-checked against Google so a client cannot claim someone else's location. */
  r.put("/google/locations", requireRole("client"), async (req, res) => {
    const { selected } = z.object({ selected: z.array(z.string().max(200)).max(200) }).parse(req.body);
    const cid = req.user!.clientId!;
    const want = new Set(selected);
    const accounts = (await query("SELECT * FROM google_accounts WHERE client_id=$1 AND status='connected' AND is_mock=$2", [cid, getProvider().mode === "mock"])).rows;
    const found: { a: any; l: GbpLocation }[] = [];
    for (const a of accounts) for (const l of await withGoogle(a.id, (t) => getProvider().listLocations(t, a.google_account_name))) found.push({ a, l });
    const allowed = new Set(found.map((f) => f.l.name));
    if (selected.some((n) => !allowed.has(n))) throw new HttpError(400, "Some locations are not available on your connected Google accounts");

    const db = await pool.connect();
    try {
      await db.query("BEGIN");
      await db.query("SELECT 1 FROM clients WHERE id=$1 FOR UPDATE", [cid]); // two phones saving at once can't both take the one place
      // One plan covers one Google profile: the first one chosen. Clients who had more before this rule keep them.
      const covered = await planProfiles(cid), elsewhere = await profilesElsewhere(req.user!);
      if ([...want].some((n) => elsewhere.has(n))) throw new HttpError(409, "This business is already in your list. Switch to it from the top of the app.");
      if (covered.size ? [...want].some((n) => !covered.has(n)) : want.size > 1) throw new HttpError(409, ONE_PROFILE);
      const usable = found.filter((f) => f.l.verified || covered.has(f.l.name));
      if ([...want].some((n) => !usable.some((f) => f.l.name === n))) throw new HttpError(409, NOT_VERIFIED);
      for (const { a, l } of usable)
        await db.query(
          `INSERT INTO business_locations(client_id, google_account_id, google_location_name, title, category, address, is_mock, is_managed, locality)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
           ON CONFLICT (client_id, google_location_name) DO UPDATE SET google_account_id=$2, title=$4, category=$5, address=$6, is_managed=$8, locality=COALESCE($9, business_locations.locality)`,
          [cid, a.id, l.name, l.title, l.category ?? null, l.address ?? null, a.is_mock, want.has(l.name), l.locality ?? null]);
      for (const n of want) await db.query("INSERT INTO plan_profiles(client_id, google_location_name, is_mock) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING", [cid, n, getProvider().mode === "mock"]);
      await db.query("COMMIT");
    } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
    const count = want.size;
    await audit(req.user!.id, "locations_selected", "client", cid, { count });
    res.json({ managed: count });
  });

  /** Disconnect: revoke Google's grant, then delete tokens, accounts, locations and their synced Google data. */
  r.post("/google/disconnect", requireRole("client"), async (req, res) => {
    const cid = req.user!.clientId!;
    const { rows } = await query(
      "SELECT t.refresh_token_enc FROM oauth_tokens t JOIN google_accounts g ON g.id=t.google_account_id WHERE g.client_id=$1", [cid]);
    // Google ends a permission for the whole Google account, which would also cut off this person's other businesses.
    const shared = (await query(
      "SELECT 1 FROM google_accounts g JOIN client_members m ON m.client_id=g.client_id WHERE m.user_id=$1 AND g.client_id<>$2 AND NOT g.is_mock LIMIT 1", [req.user!.id, cid])).rowCount;
    for (const t of shared ? [] : rows) if (t.refresh_token_enc) await getProvider().revoke(decrypt(t.refresh_token_enc)).catch(() => {});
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
    // The same Google account on this person's other businesses gets the new permission too.
    if (tokens) for (const o of (await query(
      `UPDATE google_accounts g SET status='connected', last_error=NULL, status_changed_at=now() FROM client_members m
       WHERE m.client_id=g.client_id AND m.user_id=$1 AND g.client_id<>$2 AND g.google_account_name=$3 AND NOT g.is_mock RETURNING g.id`, [actorId, clientId, a.name])).rows) await saveTokens(o.id, tokens);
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
