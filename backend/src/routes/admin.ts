import { Router } from "express";
import { z } from "zod";
import { pool, query } from "../db.js";
import { hashPassword, requireAuth, requireRole } from "../auth/auth.js";
import { audit } from "../lib/audit.js";
import { HttpError } from "../lib/http.js";
import { config } from "../config.js";
import { platformApiStatus } from "../google/index.js";

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole("super_admin"));

const NewClient = z.object({
  businessName: z.string().min(2), businessCategory: z.string().optional(), city: z.string().optional(),
  contactName: z.string().min(2), email: z.string().email(), password: z.string().min(10),
});

adminRouter.post("/clients", async (req, res) => {
  const b = NewClient.parse(req.body);
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    const c = await db.query("INSERT INTO clients(organization_id, business_name, business_category, city) VALUES ($1,$2,$3,$4) RETURNING *",
      [req.user!.organizationId, b.businessName, b.businessCategory ?? null, b.city ?? null]);
    await db.query("INSERT INTO users(organization_id, email, password_hash, full_name, role, client_id) VALUES ($1,$2,$3,$4,'client',$5)",
      [req.user!.organizationId, b.email, await hashPassword(b.password), b.contactName, c.rows[0].id]);
    await db.query("COMMIT");
    await audit(req.user!.id, "client_created", "client", c.rows[0].id);
    res.status(201).json(c.rows[0]);
  } catch (e: any) {
    await db.query("ROLLBACK");
    if (e.code === "23505") throw new HttpError(409, "Email already in use");
    throw e;
  } finally { db.release(); }
});

adminRouter.patch("/clients/:id", async (req, res) => {
  const b = z.object({ status: z.enum(["active", "suspended"]).optional(), businessName: z.string().min(2).optional() }).parse(req.body);
  const { rows } = await query(
    "UPDATE clients SET status=COALESCE($3,status), business_name=COALESCE($4,business_name) WHERE id=$1 AND organization_id=$2 RETURNING *",
    [req.params.id, req.user!.organizationId, b.status ?? null, b.businessName ?? null]);
  if (!rows[0]) throw new HttpError(404, "Not found");
  if (b.status === "active") await query("UPDATE users SET status='active' WHERE id IN (SELECT user_id FROM client_members WHERE client_id=$1)", [req.params.id]);
  if (b.status) {
    // Someone with another active business keeps using that one; someone without one can't sign in.
    await query(
      `UPDATE users u SET client_id=COALESCE(x.id, u.client_id), status=CASE WHEN x.id IS NULL THEN 'suspended' ELSE 'active' END
       FROM users v LEFT JOIN LATERAL (SELECT c.id FROM client_members m JOIN clients c ON c.id=m.client_id WHERE m.user_id=v.id AND c.status='active' ORDER BY c.created_at LIMIT 1) x ON true
       WHERE v.id=u.id AND u.client_id IN (SELECT id FROM clients WHERE status='suspended') AND u.id IN (SELECT user_id FROM client_members WHERE client_id=$1)`, [req.params.id]);
  }
  await audit(req.user!.id, "client_updated", "client", req.params.id as string, b);
  res.json(rows[0]);
});

/** A client chose the wrong Google profile: lets them choose again on the same plan. Removes the old profile's data from the app. */
adminRouter.post("/clients/:id/release-profile", async (req, res) => {
  const id = z.string().uuid().parse(req.params.id);
  if (!(await query("SELECT 1 FROM clients WHERE id=$1 AND organization_id=$2", [id, req.user!.organizationId])).rowCount) throw new HttpError(404, "Not found");
  await query("WITH gone AS (DELETE FROM plan_profiles WHERE client_id=$1) DELETE FROM business_locations WHERE client_id=$1", [id]);
  await audit(req.user!.id, "plan_profile_released", "client", id);
  res.json({ ok: true });
});

adminRouter.post("/employees", async (req, res) => {
  const b = z.object({ fullName: z.string().min(2), email: z.string().email(), password: z.string().min(10) }).parse(req.body);
  try {
    const { rows } = await query(
      "INSERT INTO users(organization_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,'employee') RETURNING id, email, full_name, role",
      [req.user!.organizationId, b.email, await hashPassword(b.password), b.fullName]);
    await audit(req.user!.id, "employee_created", "user", rows[0].id);
    res.status(201).json(rows[0]);
  } catch (e: any) {
    if (e.code === "23505") throw new HttpError(409, "Email already in use");
    throw e;
  }
});

adminRouter.get("/employees", async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.email, u.full_name, u.status, COALESCE(array_agg(a.client_id) FILTER (WHERE a.client_id IS NOT NULL), '{}') AS client_ids
     FROM users u LEFT JOIN client_assignments a ON a.employee_id=u.id
     WHERE u.organization_id=$1 AND u.role='employee' GROUP BY u.id ORDER BY u.full_name`, [req.user!.organizationId]);
  res.json(rows);
});

adminRouter.post("/assignments", async (req, res) => {
  const b = z.object({ employeeId: z.string().uuid(), clientId: z.string().uuid() }).parse(req.body);
  const ok = await query(
    `SELECT 1 FROM users u, clients c WHERE u.id=$1 AND u.role='employee' AND u.organization_id=$3 AND c.id=$2 AND c.organization_id=$3`,
    [b.employeeId, b.clientId, req.user!.organizationId]);
  if (!ok.rows[0]) throw new HttpError(404, "Employee or client not found");
  await query("INSERT INTO client_assignments(employee_id, client_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [b.employeeId, b.clientId]);
  await audit(req.user!.id, "client_assigned", "client", b.clientId, { employeeId: b.employeeId });
  res.status(201).json({ ok: true });
});

adminRouter.delete("/assignments", async (req, res) => {
  const b = z.object({ employeeId: z.string().uuid(), clientId: z.string().uuid() }).parse(req.body);
  await query("DELETE FROM client_assignments WHERE employee_id=$1 AND client_id=$2", [b.employeeId, b.clientId]);
  await audit(req.user!.id, "client_unassigned", "client", b.clientId, { employeeId: b.employeeId });
  res.json({ ok: true });
});

adminRouter.get("/stats", async (req, res) => {
  const org = req.user!.organizationId;
  const { rows } = await query(
    `SELECT
      (SELECT count(*) FROM clients WHERE organization_id=$1)::int AS total_clients,
      (SELECT count(*) FROM clients WHERE organization_id=$1 AND status='active')::int AS active_clients,
      (SELECT count(*) FROM business_locations l JOIN clients c ON c.id=l.client_id WHERE c.organization_id=$1)::int AS locations,
      (SELECT count(*) FROM business_reviews r JOIN business_locations l ON l.id=r.location_id JOIN clients c ON c.id=l.client_id WHERE c.organization_id=$1)::int AS reviews,
      (SELECT count(*) FROM business_reviews r JOIN business_locations l ON l.id=r.location_id JOIN clients c ON c.id=l.client_id WHERE c.organization_id=$1 AND r.reply_status='published')::int AS replies_published,
      (SELECT count(*) FROM business_reviews r JOIN business_locations l ON l.id=r.location_id JOIN clients c ON c.id=l.client_id WHERE c.organization_id=$1 AND r.reply_status='awaiting_approval')::int AS pending_approvals,
      (SELECT COALESCE(sum(input_tokens+output_tokens),0) FROM ai_usage u JOIN clients c ON c.id=u.client_id WHERE c.organization_id=$1 AND u.created_at > date_trunc('month', now()))::int AS ai_tokens_this_month`,
    [org]);
  res.json(rows[0]);
});

const GoogleConfig = z.object({
  cloudProjectId: z.string().max(100).default(""),
  approvalStatus: z.enum(["not_applied", "pending", "approved", "rejected"]).default("not_applied"),
  consentScreenStatus: z.enum(["not_configured", "testing", "in_verification", "verified"]).default("not_configured"),
  privacyPolicyUrl: z.string().url().or(z.literal("")).default(""),
  termsUrl: z.string().url().or(z.literal("")).default(""),
  deletionInstructionsUrl: z.string().url().or(z.literal("")).default(""),
});

async function loadGoogleConfig() {
  const { rows } = await query("SELECT value FROM app_settings WHERE key='google_api'");
  const c = GoogleConfig.parse(rows[0]?.value ?? {});
  // This server publishes its own public pages (routes/public.ts), so use them when no other address was saved.
  return {
    ...c,
    privacyPolicyUrl: c.privacyPolicyUrl || `${config.publicUrl}/privacy`,
    termsUrl: c.termsUrl || `${config.publicUrl}/terms`,
    deletionInstructionsUrl: c.deletionInstructionsUrl || `${config.publicUrl}/delete-account`,
  };
}

/** API configuration page data. Secrets are never returned, only whether they are set. */
adminRouter.get("/google-config", async (_req, res) => {
  const saved = await loadGoogleConfig();
  const errors = await query(
    `SELECT g.display_name, g.status, g.last_error, g.status_changed_at FROM google_accounts g
     WHERE g.status <> 'connected' ORDER BY g.status_changed_at DESC NULLS LAST LIMIT 20`);
  res.json({
    ...saved,
    mode: config.gbpMode,
    status: platformApiStatus(saved.approvalStatus === "approved"),
    clientIdSet: !!config.google.clientId, clientSecretSet: !!config.google.clientSecret,
    redirectUrl: config.google.redirectUrl,
    recentAccountErrors: errors.rows,
  });
});

adminRouter.put("/google-config", async (req, res) => {
  const b = GoogleConfig.parse(req.body);
  await query(`INSERT INTO app_settings(key, value) VALUES ('google_api',$1)
    ON CONFLICT (key) DO UPDATE SET value=$1, updated_at=now()`, [JSON.stringify(b)]);
  await audit(req.user!.id, "google_config_updated", "app_settings", "google_api", b);
  res.json({ ok: true });
});

/** Google API approval readiness checklist. Each item is computed; nothing is marked done by assumption. */
adminRouter.get("/google-readiness", async (_req, res) => {
  const c = await loadGoogleConfig();
  const live = await query("SELECT count(*)::int n FROM google_accounts WHERE NOT is_mock AND status='connected'");
  const items = [
    { key: "cloud_project", label: "Google Cloud project ID recorded", done: !!c.cloudProjectId },
    { key: "oauth_client", label: "OAuth client ID and secret set on the server", done: !!config.google.clientId && !!config.google.clientSecret },
    { key: "redirect_url", label: "Authorized redirect URL uses HTTPS", done: config.google.redirectUrl.startsWith("https://") },
    { key: "privacy_policy", label: "Public privacy policy URL", done: !!c.privacyPolicyUrl },
    { key: "terms", label: "Public terms of service URL", done: !!c.termsUrl },
    { key: "deletion", label: "Account deletion instructions URL", done: !!c.deletionInstructionsUrl },
    { key: "consent_screen", label: "OAuth consent screen verified (business.manage scope)", done: c.consentScreenStatus === "verified", detail: c.consentScreenStatus },
    { key: "api_access", label: "Business Profile API access approved by Google", done: c.approvalStatus === "approved", detail: c.approvalStatus },
    { key: "live_mode", label: "Server switched to live mode (GBP_MODE=live)", done: config.gbpMode === "live" },
    { key: "connection_test", label: "At least one real Google account connected successfully", done: live.rows[0].n > 0 },
  ];
  res.json({ ready: items.every((i) => i.done), items });
});
