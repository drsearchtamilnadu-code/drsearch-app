import { query } from "./db.js";
import { hashPassword } from "./auth/auth.js";

/**
 * First start on a fresh server: if there are no users yet and ADMIN_EMAIL / ADMIN_PASSWORD
 * are set, create the DR.SEARCH organization and its super admin. Does nothing afterwards.
 */
export async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email) return;
  const { rows } = await query("SELECT count(*)::int AS n FROM users");
  if (rows[0].n > 0) return;
  if (password.length < 10) { console.warn("ADMIN_PASSWORD must be at least 10 characters; admin not created"); return; }
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,'DR.SEARCH Admin','super_admin')",
    [org.rows[0].id, email, await hashPassword(password)]);
  console.log("Created first super admin:", email);
}
