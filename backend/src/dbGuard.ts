import { pool } from "./db.js";
import { config } from "./config.js";

/**
 * Stops a test server from running on the real database.
 * The live server marks its database as "production" at start. A test server (APP_ENV=staging, or any server
 * with TEST_LOGINS on) refuses to start on a database that carries that mark, before it runs migrations,
 * creates test accounts or starts its post publisher.
 */
export function isTestServer() {
  return process.env.APP_ENV === "staging" || config.testLogins;
}

export async function guardDatabase(testServer = isTestServer()) {
  await pool.query("CREATE TABLE IF NOT EXISTS app_instance (key text PRIMARY KEY, env text NOT NULL, marked_at timestamptz NOT NULL DEFAULT now())");
  if (!testServer) {
    await pool.query("INSERT INTO app_instance(key, env) VALUES ('database','production') ON CONFLICT (key) DO NOTHING");
    return;
  }
  const row = (await pool.query("SELECT env FROM app_instance WHERE key='database'")).rows[0];
  if (row?.env === "production") {
    throw new Error("This is a test server, but DATABASE_URL points to the live database. Set DATABASE_URL to the Neon staging branch.");
  }
}
