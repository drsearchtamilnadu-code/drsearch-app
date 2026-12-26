import { Router } from "express";
import { z } from "zod";
import { query, pool } from "../db.js";
import { requireAuth, verifyPassword } from "../auth/auth.js";
import { HttpError } from "../lib/http.js";
import { audit } from "../lib/audit.js";
import { stopAllForDeletion } from "../services/billing.js";

/** Signed-in account actions required by Google Play: delete my account, report AI content. */
export const accountRouter = Router();
accountRouter.use(requireAuth);

/**
 * Deletes the signed-in account right away.
 * A client's whole business workspace goes with it (Google connection, tokens, locations, reviews, posts).
 * The organization owner (super admin) cannot delete themselves here, or nobody could run the service.
 */
accountRouter.post("/account/delete", async (req, res) => {
  const { password } = z.object({ password: z.string().min(1) }).parse(req.body);
  const { rows } = await query("SELECT id, role, client_id, password_hash FROM users WHERE id=$1", [req.user!.id]);
  const u = rows[0];
  if (!u) throw new HttpError(404, "Account not found");
  if (!(await verifyPassword(password, u.password_hash))) throw new HttpError(401, "Wrong password");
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
