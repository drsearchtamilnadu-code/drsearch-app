import { pool, query } from "../db.js";
import { HttpError } from "../lib/http.js";
import { getProvider } from "../google/index.js";
import type { AuthUser } from "../auth/auth.js";
import { withGoogle } from "./googleAuth.js";
import { stopAllForDeletion } from "./billing.js";

export const ONE_PROFILE = "One plan covers one Google Business Profile. Add this one as a new business and start a plan for it.";
export const NOT_VERIFIED = "Google has not verified this business yet, or has paused it. Finish the verification on Google, then try again.";
const MAX_BUSINESSES = 50;

/** Every business of this person, the open one first, with the Google profile and plan of each. */
export async function listBusinesses(user: AuthUser) {
  const { rows } = await query(
    `SELECT c.id, c.business_name, c.city, c.status, (c.id=$2) AS current, l.title, l.address, l.locality, l.logo_url, l.cover_url, COALESCE(l.is_mock, false) AS is_mock,
       (l.id IS NOT NULL) AS connected, c.requires_payment,
       EXISTS (SELECT 1 FROM subscriptions s WHERE s.client_id=c.id AND s.status IN ('active','past_due')) AS has_plan
     FROM client_members m JOIN clients c ON c.id=m.client_id
     LEFT JOIN LATERAL (SELECT * FROM business_locations b WHERE b.client_id=c.id AND b.is_managed ORDER BY b.created_at, b.title LIMIT 1) l ON true
     WHERE m.user_id=$1 ORDER BY (c.id=$2) DESC, c.created_at`, [user.id, user.clientId]);
  return rows.map(({ requires_payment, has_plan, ...b }) => ({ ...b, needs_plan: requires_payment && !has_plan, can_remove: rows.length > 1 && requires_payment && !has_plan }));
}

/** The Google profiles this business's plan already covers. Empty until the first one is chosen. */
export async function planProfiles(clientId: string): Promise<Set<string>> {
  const { rows } = await query("SELECT google_location_name n FROM plan_profiles WHERE client_id=$1 AND is_mock=$2", [clientId, getProvider().mode === "mock"]);
  return new Set(rows.map((r) => r.n));
}

/** Profiles covered by the person's other businesses: location name -> business id. */
export async function profilesElsewhere(user: AuthUser): Promise<Map<string, string>> {
  const { rows } = await query(
    "SELECT p.google_location_name n, p.client_id c FROM plan_profiles p JOIN client_members m ON m.client_id=p.client_id WHERE m.user_id=$1 AND p.client_id<>$2 AND p.is_mock=$3",
    [user.id, user.clientId, getProvider().mode === "mock"]);
  return new Map(rows.map((r) => [r.n, r.c]));
}

/**
 * Adds another Google profile as its own business and opens it. It has no plan yet, so the plan screen comes next.
 * The Google sign-in is copied, so the person doesn't have to connect the same Google account again.
 */
export async function addBusiness(user: AuthUser, accountId: string, locationName: string): Promise<string> {
  const from = user.clientId!;
  const account = (await query("SELECT * FROM google_accounts WHERE id=$1 AND client_id=$2 AND is_mock=$3", [accountId, from, getProvider().mode === "mock"])).rows[0];
  if (!account) throw new HttpError(404, "Google account not found. Please connect Google again.");
  // Read from Google, never from the app, so nobody can add a profile they don't manage.
  const l = (await withGoogle(account.id, (t) => getProvider().listLocations(t, account.google_account_name))).find((x) => x.name === locationName);
  if (!l) throw new HttpError(400, "This business is not available on your connected Google account");
  if (!l.verified) throw new HttpError(409, NOT_VERIFIED);

  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    await db.query("SELECT 1 FROM users WHERE id=$1 FOR UPDATE", [user.id]); // a double tap waits here, then finds the first one
    const mine = (await db.query("SELECT client_id FROM client_members WHERE user_id=$1", [user.id])).rows.map((r) => r.client_id);
    const taken = await db.query("SELECT 1 FROM plan_profiles WHERE client_id = ANY($1::uuid[]) AND google_location_name=$2", [mine, locationName]);
    if (taken.rowCount) throw new HttpError(409, "This business is already in your list. Switch to it from the top of the app.");
    const own = await db.query("SELECT 1 FROM plan_profiles WHERE client_id=$1 AND is_mock=$2", [from, account.is_mock]);
    if (!own.rowCount) throw new HttpError(409, "Choose the first business for your current plan before you add another.");
    if (mine.length >= MAX_BUSINESSES) throw new HttpError(409, "You have reached the most businesses one account can have. Please contact us.");
    const id = (await db.query(
      `INSERT INTO clients(organization_id, business_name, business_category, city, phone, requires_payment, signup_source, intro_allowed)
       SELECT organization_id, $2, $3, $4, phone, true, signup_source, false FROM clients WHERE id=$1 RETURNING id`,
      [from, String(l.title).slice(0, 120), l.category ?? null, l.locality ?? null])).rows[0].id;
    const acc = (await db.query(
      `INSERT INTO google_accounts(client_id, google_account_name, display_name, status, is_mock)
       SELECT $2, google_account_name, display_name, status, is_mock FROM google_accounts WHERE id=$1 RETURNING id`, [account.id, id])).rows[0].id;
    await db.query(
      `INSERT INTO oauth_tokens(google_account_id, refresh_token_enc, access_token_enc, expires_at)
       SELECT $2, refresh_token_enc, access_token_enc, expires_at FROM oauth_tokens WHERE google_account_id=$1`, [account.id, acc]);
    await db.query(
      `INSERT INTO business_locations(client_id, google_account_id, google_location_name, title, category, address, locality, is_mock, is_managed)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,true)`, [id, acc, l.name, l.title, l.category ?? null, l.address ?? null, l.locality ?? null, account.is_mock]);
    await db.query("INSERT INTO plan_profiles(client_id, google_location_name, is_mock) VALUES ($1,$2,$3)", [id, l.name, account.is_mock]);
    // The team that looks after the first business looks after this one too.
    await db.query("INSERT INTO client_assignments(employee_id, client_id) SELECT employee_id, $2 FROM client_assignments WHERE client_id=$1", [from, id]);
    await db.query("UPDATE users SET client_id=$2 WHERE id=$1", [user.id, id]);
    await db.query("COMMIT");
    return id;
  } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
}

export async function switchBusiness(user: AuthUser, clientId: string) {
  const b = (await query("SELECT c.status FROM client_members m JOIN clients c ON c.id=m.client_id WHERE m.user_id=$1 AND m.client_id=$2", [user.id, clientId])).rows[0];
  if (!b) throw new HttpError(404, "Not found");
  if (b.status !== "active") throw new HttpError(403, "This business is suspended. Please contact DR.SEARCH.");
  await query("UPDATE users SET client_id=$2 WHERE id=$1", [user.id, clientId]);
}

/** Removes a business that has no running plan, with its data in the app. The Google profile itself is not touched. */
export async function removeBusiness(user: AuthUser, clientId: string) {
  const all = await listBusinesses(user);
  const b = all.find((x) => x.id === clientId);
  if (!b) throw new HttpError(404, "Not found");
  if (all.length < 2) throw new HttpError(409, "This is your only business. To leave, delete your account under Profile.");
  if (!b.can_remove) throw new HttpError(409, "This business has a running plan. Cancel the plan first. You can remove the business when it ends.");
  const others = await query("SELECT 1 FROM client_members WHERE client_id=$1 AND user_id<>$2", [clientId, user.id]);
  if (others.rowCount) throw new HttpError(409, "Other people use this business too. Please contact us to remove it.");
  await stopAllForDeletion(clientId); // an unfinished checkout must not be paid after this
  const next = all.find((x) => x.id !== clientId && x.status === "active" && !x.needs_plan) ?? all.find((x) => x.id !== clientId && x.status === "active");
  if (!next) throw new HttpError(409, "Your other businesses are suspended. Please contact us.");
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    // Deleting a business deletes the users who have it open, so move the person first.
    await db.query("UPDATE users SET client_id=$2 WHERE id=$1 AND client_id=$3", [user.id, next.id, clientId]);
    await db.query("DELETE FROM clients WHERE id=$1", [clientId]);
    await db.query("COMMIT");
  } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
}
