import { randomBytes } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import type { NextFunction, Request, Response } from "express";
import { pool, query } from "../db.js";
import { config } from "../config.js";
import { hashPassword } from "../auth/auth.js";
import { HttpError } from "../lib/http.js";

export interface GoogleIdentity { sub: string; email: string; name: string }

/** Checks a Google ID token from the app. Only our own OAuth client IDs are accepted, and the email must be verified. */
export type VerifyGoogle = (idToken: string) => Promise<GoogleIdentity>;
const oauth = new OAuth2Client();
export const verifyGoogleIdToken: VerifyGoogle = async (idToken) => {
  if (!config.google.signinClientIds.length) throw new HttpError(503, "Google sign-in is not set up on the server yet");
  let p;
  try { p = (await oauth.verifyIdToken({ idToken, audience: config.google.signinClientIds })).getPayload(); }
  catch { throw new HttpError(401, "Google sign-in failed. Please try again."); }
  if (!p?.sub || !p.email || !p.email_verified) throw new HttpError(401, "Your Google account email is not verified");
  return { sub: p.sub, email: p.email.toLowerCase(), name: p.name?.trim() || p.email.split("@")[0] };
};

/**
 * Finds the user for a Google identity, or signs up a new client.
 * An existing account with the same email is linked on first Google sign-in (Google has verified the email).
 */
export async function findOrCreateGoogleUser(g: GoogleIdentity): Promise<{ user: any; created: boolean }> {
  const bySub = await query("SELECT * FROM users WHERE google_sub=$1", [g.sub]);
  if (bySub.rows[0]) return { user: bySub.rows[0], created: false };
  const byEmail = await query("SELECT * FROM users WHERE lower(email)=$1", [g.email]);
  if (byEmail.rows[0]) {
    const u = (await query("UPDATE users SET google_sub=$2 WHERE id=$1 RETURNING *", [byEmail.rows[0].id, g.sub])).rows[0];
    return { user: u, created: false };
  }
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    let org = (await db.query("SELECT id FROM organizations ORDER BY created_at LIMIT 1")).rows[0];
    if (!org) org = (await db.query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id")).rows[0];
    const client = (await db.query(
      "INSERT INTO clients(organization_id, business_name, requires_payment, signup_source) VALUES ($1,$2,true,'google') RETURNING id",
      [org.id, `${g.name}'s business`])).rows[0];
    // No password: this account signs in with Google. A random hash keeps password sign-in impossible.
    const user = (await db.query(
      `INSERT INTO users(organization_id, email, password_hash, full_name, role, client_id, google_sub)
       VALUES ($1,$2,$3,$4,'client',$5,$6) RETURNING *`,
      [org.id, g.email, await hashPassword(randomBytes(32).toString("hex")), g.name, client.id, g.sub])).rows[0];
    await db.query("COMMIT");
    return { user, created: true };
  } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
}

/** Indian mobile number -> +91XXXXXXXXXX, or null if it isn't one. */
export function normalizeIndianMobile(input: string): string | null {
  let d = input.replace(/[\s\-()]/g, "");
  if (d.startsWith("+91")) d = d.slice(3); else if (d.startsWith("0091")) d = d.slice(4); else if (d.length === 12 && d.startsWith("91")) d = d.slice(2); else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

/** What a client still has to do before the dashboard opens. Staff accounts have nothing to do. */
export async function onboardingState(userId: string): Promise<{ needsProfile: boolean; needsPlan: boolean }> {
  const { rows } = await query(
    `SELECT u.role, u.phone, c.requires_payment,
       EXISTS (SELECT 1 FROM subscriptions s WHERE s.client_id=c.id AND s.status IN ('active','past_due')) AS has_plan
     FROM users u LEFT JOIN clients c ON c.id=u.client_id WHERE u.id=$1`, [userId]);
  const r = rows[0];
  if (!r || r.role !== "client") return { needsProfile: false, needsPlan: false };
  return { needsProfile: r.requires_payment && !r.phone, needsPlan: !!r.requires_payment && !r.has_plan };
}

/** Paths an unpaid client may still use: their account, the plan and payment, and business details. */
const OPEN = /^\/(account\/|ai-reports$|plans$|clients\/[^/]+\/(subscription|business)$)/;

/**
 * Server-side gate: a client who signed up in the app can't use the dashboard, reviews, posts or Google
 * features until Razorpay reports their plan as running. The app gates too, but this is what enforces it.
 */
export async function requirePlan(req: Request, _res: Response, next: NextFunction) {
  if (req.user?.role !== "client" || OPEN.test(req.path)) return next();
  try {
    const s = await onboardingState(req.user.id);
    if (s.needsProfile) return next(new HttpError(403, "Please finish creating your account first"));
    if (s.needsPlan) return next(new HttpError(402, "Please start your DR.SEARCH plan to use this"));
    next();
  } catch (e) { next(e); }
}
