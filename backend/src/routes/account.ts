import { Router } from "express";
import { z } from "zod";
import { query, pool } from "../db.js";
import { requireAuth, verifyPassword } from "../auth/auth.js";
import { HttpError } from "../lib/http.js";
import { audit } from "../lib/audit.js";
import { stopAllForDeletion } from "../services/billing.js";
import { normalizeIndianMobile, onboardingState } from "../services/signup.js";

/** Signed-in account actions required by Google Play: delete my account, report AI content. */
export const accountRouter = Router();
accountRouter.use(requireAuth);

/**
 * Deletes the signed-in account right away.
 * A client's whole business workspace goes with it (Google connection, tokens, locations, reviews, posts).
 * The organization owner (super admin) cannot delete themselves here, or nobody could run the service.
 */
accountRouter.post("/account/delete", async (req, res) => {
  const { password, confirm } = z.object({ password: z.string().min(1).optional(), confirm: z.string().optional() }).parse(req.body);
  const { rows } = await query("SELECT id, role, client_id, password_hash, google_sub FROM users WHERE id=$1", [req.user!.id]);
  const u = rows[0];
  if (!u) throw new HttpError(404, "Account not found");
  // Google sign-in accounts have no password, so they confirm by typing DELETE instead.
  const ok = u.google_sub && confirm === "DELETE" ? true : !!password && await verifyPassword(password, u.password_hash);
  if (!ok) throw new HttpError(401, u.google_sub ? "Type DELETE to confirm" : "Wrong password");
  if (u.role === "super_admin") throw new HttpError(409, "The owner account can't be deleted from the app. Transfer ownership first or contact support.");
  if (u.role === "client") {
    const others = await query("SELECT 1 FROM users WHERE client_id=$1 AND id<>$2 LIMIT 1", [u.client_id, u.id]);
    if (!others.rowCount) {
      try { await stopAllForDeletion(u.client_id); }
      catch (e) {
        console.error("autopay stop before deletion", e);
        throw new HttpError(502, "We couldn't stop your plan's automatic payments, so nothing was deleted. Please try again in a few minutes.");
      }
    }
  }
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    if (u.role === "client") {
      const others = await db.query("SELECT 1 FROM users WHERE client_id=$1 AND id<>$2 LIMIT 1", [u.client_id, u.id]);
      if (others.rowCount) await db.query("DELETE FROM users WHERE id=$1", [u.id]);
      else await db.query("DELETE FROM clients WHERE id=$1", [u.client_id]); // cascades to users and all business data
    } else {
      await db.query("DELETE FROM users WHERE id=$1", [u.id]);
    }
    await db.query("COMMIT");
  } catch (e) { await db.query("ROLLBACK"); throw e; } finally { db.release(); }
  await audit(null, "account.deleted", "user", u.id, { role: u.role });
  res.json({ deleted: true });
});

accountRouter.post("/ai-reports", async (req, res) => {
  const b = z.object({
    kind: z.enum(["review_reply", "post", "keywords", "services"]),
    content: z.string().min(1).max(5000),
    reason: z.string().max(1000).optional(),
    clientId: z.string().uuid().optional(),
  }).parse(req.body);
  await query("INSERT INTO ai_content_reports(user_id, client_id, kind, content, reason) VALUES ($1,$2,$3,$4,$5)",
    [req.user!.id, b.clientId ?? req.user!.clientId, b.kind, b.content, b.reason ?? null]);
  res.status(201).json({ ok: true });
});

/**
 * "Create your account" step after Google sign-in: name, business name and mobile number.
 * The mobile number is saved on the user and on the client's business record.
 */
accountRouter.put("/account/profile", async (req, res) => {
  const b = z.object({
    fullName: z.string().trim().min(2).max(80),
    businessName: z.string().trim().min(2).max(120).optional(),
    city: z.string().trim().max(80).optional(),
    phone: z.string().max(20),
  }).parse(req.body);
  const phone = normalizeIndianMobile(b.phone);
  if (!phone) throw new HttpError(400, "Enter a valid 10-digit Indian mobile number");
  await query("UPDATE users SET full_name=$2, phone=$3 WHERE id=$1", [req.user!.id, b.fullName, phone]);
  if (req.user!.role === "client") {
    await query(
      `UPDATE clients SET phone=$2, business_name=COALESCE($3, business_name), city=COALESCE(NULLIF($4,''), city) WHERE id=$1`,
      [req.user!.clientId, phone, b.businessName ?? null, b.city ?? null]);
  }
  await audit(req.user!.id, "profile_completed", "user", req.user!.id);
  const { rows } = await query("SELECT id, email, full_name, role, client_id, phone FROM users WHERE id=$1", [req.user!.id]);
  res.json({ ...rows[0], ...(await onboardingState(req.user!.id)) });
});
