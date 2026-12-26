import { query } from "./db.js";
import { hashPassword } from "./auth/auth.js";

/**
 * If there is no super admin yet and ADMIN_EMAIL / ADMIN_PASSWORD are set, create one.
 * Clients can sign up in the app before the admin exists, so this looks for an admin, not for any user.
 */
export async function bootstrapAdmin() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email) return;
  if ((await query("SELECT 1 FROM users WHERE role='super_admin' LIMIT 1")).rowCount) return;
  if (password.length < 10) { console.warn("ADMIN_PASSWORD must be at least 10 characters; admin not created"); return; }
  if ((await query("SELECT 1 FROM users WHERE lower(email)=$1", [email])).rowCount) {
    console.warn("ADMIN_EMAIL already belongs to another account; admin not created. Use a different email.");
    return;
  }
  // Same organization that app sign-ups join, so the admin sees those clients.
  const org = (await query("SELECT id FROM organizations ORDER BY created_at LIMIT 1")).rows[0]
    ?? (await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id")).rows[0];
  await query("INSERT INTO users(organization_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,'DR.SEARCH Admin','super_admin')",
    [org.id, email, await hashPassword(password)]);
  console.log("Created first super admin");
}
