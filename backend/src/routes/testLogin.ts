import { Router } from "express";
import { z } from "zod";
import { randomBytes } from "node:crypto";
import { pool, query } from "../db.js";
import { hashPassword, signToken } from "../auth/auth.js";
import { config } from "../config.js";
import { HttpError } from "../lib/http.js";

/**
 * TEST VERSION ONLY: one-tap sign-in as an admin, a DR.SEARCH team member or a business owner whose plan
 * needs no payment, so every screen can be tried without paying. Switched on only by TEST_LOGINS=true,
 * which is set on the test server and never on the live one; anywhere else this route answers 404.
 * Remove it, with the buttons in the app, before the app is finished.
 */
export const testLoginRouter = Router();

const ACCOUNTS = {
  super_admin: { email: "test-admin@drsearch.test", name: "Test Admin" },
  employee: { email: "test-team@drsearch.test", name: "Test Team Member" },
  client: { email: "test-owner@drsearch.test", name: "Test Business Owner" },
} as const;

async function ensureTestAccounts() {
  const db = await pool.connect();
  try {
    await db.query("BEGIN");
    let org = (await db.query("SELECT id FROM organizations ORDER BY created_at LIMIT 1")).rows[0];
    if (!org) org = (await db.query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id")).rows[0];
    // Unusable random passwords: these accounts can only be reached through this route.
    const pw = await hashPassword(randomBytes(24).toString("hex"));
    const find = async (email: string) => (await db.query("SELECT * FROM users WHERE lower(email)=lower($1)", [email])).rows[0];

    let owner = await find(ACCOUNTS.client.email);
    if (!owner) {
      // Created like an admin-added client: requires_payment stays false, so no plan is needed.
      const c = (await db.query(
        "INSERT INTO clients(organization_id, business_name, business_category, city) VALUES ($1,'Test Business','Dentist','Madurai') RETURNING id",
        [org.id])).rows[0];
      owner = (await db.query(
        "INSERT INTO users(organization_id, email, password_hash, full_name, role, client_id) VALUES ($1,$2,$3,$4,'client',$5) RETURNING *",
        [org.id, ACCOUNTS.client.email, pw, ACCOUNTS.client.name, c.id])).rows[0];
    }
    for (const role of ["super_admin", "employee"] as const) {
      if (await find(ACCOUNTS[role].email)) continue;
      const u = (await db.query(
        "INSERT INTO users(organization_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,$5) RETURNING id",
        [org.id, ACCOUNTS[role].email, pw, ACCOUNTS[role].name, role])).rows[0];
      if (role === "employee") await db.query(
        "INSERT INTO client_assignments(employee_id, client_id) VALUES ($1,$2) ON CONFLICT DO NOTHING", [u.id, owner.client_id]);
    }
    await db.query("COMMIT");
  } catch (e) {
    await db.query("ROLLBACK");
    throw e;
  } finally {
    db.release();
  }
}

testLoginRouter.post("/test-login", async (req, res) => {
  if (!config.testLogins) throw new HttpError(404, "Not found");
  const { role } = z.object({ role: z.enum(["super_admin", "employee", "client"]) }).parse(req.body);
  await ensureTestAccounts();
  const u = (await query("SELECT * FROM users WHERE lower(email)=lower($1)", [ACCOUNTS[role].email])).rows[0];
  const user = { id: u.id, role: u.role, organizationId: u.organization_id, clientId: u.client_id };
  res.json({ token: signToken(user), user: { id: u.id, email: u.email, fullName: u.full_name, role: u.role, clientId: u.client_id } });
});
