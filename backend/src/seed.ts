import { pool, query } from "./db.js";
import { hashPassword } from "./auth/auth.js";
import { migrate } from "./migrate.js";

/** Creates the DR.SEARCH organization and the first super admin. Usage: npm run seed -- admin@drsearch.in 'StrongPassword123' */
const [email, password] = process.argv.slice(2);
if (!email || !password || password.length < 10) { console.error("usage: npm run seed -- <email> <password (10+ chars)>"); process.exit(1); }
await migrate();
const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
await query("INSERT INTO users(organization_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,'DR.SEARCH Admin','super_admin')",
  [org.rows[0].id, email, await hashPassword(password)]);
console.log("Super admin created:", email);
await pool.end();
