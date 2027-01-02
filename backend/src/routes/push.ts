import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { z } from "zod";
import { query } from "../db.js";
import { requireAuth, requireRole } from "../auth/auth.js";
import { audit } from "../lib/audit.js";
import { HttpError } from "../lib/http.js";
import { deliver, isExpoToken, type PushApi } from "../services/push.js";

const Token = z.object({ token: z.string().refine(isExpoToken, "Not an Expo push token") });
const NewNotification = z.object({
  requestId: z.string().min(8).max(64),
  clientId: z.string().uuid().nullable(),
  title: z.string().trim().min(1).max(60),
  body: z.string().trim().min(1).max(500),
});

/** Phone notifications: phones register here, the admin sends, and clients read what they were sent. */
export function pushRouter(push: PushApi) {
  const r = Router();

  r.post("/push/register", requireAuth, async (req, res) => {
    const { token } = Token.parse(req.body);
    await query(
      `INSERT INTO push_devices(token, user_id) VALUES ($1,$2)
       ON CONFLICT (token) DO UPDATE SET user_id=$2, last_seen_at=now()`, [token, req.user!.id]);
    res.json({ ok: true });
  });

  // No sign-in needed: signing out must work after the session has expired, and only the phone itself knows its token.
  r.post("/push/unregister", rateLimit({ windowMs: 15 * 60_000, limit: 30 }), async (req, res) => {
    const { token } = Token.parse(req.body);
    await query("DELETE FROM push_devices WHERE token=$1", [token]);
    res.json({ ok: true });
  });

  /** The signed-in client's own messages: those to everyone since they joined, and those sent only to them. */
  r.get("/notifications", requireAuth, requireRole("client"), async (req, res) => {
    const { rows } = await query(
      `SELECT n.id, n.title, n.body, n.created_at FROM notifications n JOIN users u ON u.id=$1
       WHERE n.organization_id=u.organization_id AND (n.client_id IN (SELECT client_id FROM client_members WHERE user_id=u.id) OR (n.client_id IS NULL AND n.created_at >= u.created_at))
       ORDER BY n.created_at DESC LIMIT 50`, [req.user!.id]);
    res.json(rows);
  });

  r.get("/admin/notifications", requireAuth, requireRole("super_admin"), async (req, res) => {
    const org = req.user!.organizationId;
    const phones = await query(
      `SELECT m.client_id, count(*)::int AS phones FROM push_devices d JOIN users u ON u.id=d.user_id JOIN client_members m ON m.user_id=u.id
       WHERE u.organization_id=$1 AND u.role='client' AND u.status='active' GROUP BY m.client_id`, [org]);
    const sent = await query(
      `SELECT n.id, n.title, n.body, n.devices, n.sent, n.failed, n.error, n.created_at, n.client_id, c.business_name
       FROM notifications n LEFT JOIN clients c ON c.id=n.client_id
       WHERE n.organization_id=$1 ORDER BY n.created_at DESC LIMIT 20`, [org]);
    res.json({ phonesByClient: Object.fromEntries(phones.rows.map((p) => [p.client_id, p.phones])), sent: sent.rows });
  });

  r.post("/admin/notifications", requireAuth, requireRole("super_admin"), async (req, res) => {
    const b = NewNotification.parse(req.body);
    const org = req.user!.organizationId;
    if (b.clientId && !(await query("SELECT 1 FROM clients WHERE id=$1 AND organization_id=$2", [b.clientId, org])).rowCount) throw new HttpError(404, "Client not found");
    const saved = await query(
      `INSERT INTO notifications(organization_id, client_id, request_id, title, body, created_by) VALUES ($1,$2,$3,$4,$5,$6)
       ON CONFLICT (organization_id, request_id) DO NOTHING RETURNING *`,
      [org, b.clientId, b.requestId, b.title, b.body, req.user!.id]);
    if (!saved.rows[0]) {
      // The same Send arrived again (for example after a lost connection): report the first one, don't send twice.
      const first = (await query("SELECT * FROM notifications WHERE organization_id=$1 AND request_id=$2", [org, b.requestId])).rows[0];
      if (!first.finished_at) throw new HttpError(409, "This message is already being sent. Check the Sent list in a minute.");
      return void res.json(first);
    }
    const n = await deliver(push, saved.rows[0]);
    await audit(req.user!.id, "notification_sent", "notification", n.id, { clientId: b.clientId, sent: n.sent, failed: n.failed });
    res.status(201).json(n);
  });

  return r;
}
