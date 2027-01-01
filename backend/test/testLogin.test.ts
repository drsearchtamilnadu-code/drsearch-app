import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "mock";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
delete process.env.TEST_LOGINS;

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const app = createApp({} as any, {} as any);
const login = (role: string, code?: string) => request(app).post("/auth/test-login").send({ role, code });

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
});
after(async () => { config.testLogins = false; await pool.end(); });

test("test logins are off unless TEST_LOGINS=true (the live server)", async () => {
  assert.equal(config.testLogins, false);
  assert.equal((await login("super_admin")).status, 404);
  assert.equal((await query("SELECT count(*)::int AS n FROM users")).rows[0].n, 0);
});

test("on the test server each role signs in, and the owner needs no payment", async () => {
  config.testLogins = true;
  const admin = await login("super_admin");
  assert.equal(admin.status, 200);
  assert.equal(admin.body.user.role, "super_admin");
  assert.equal((await request(app).get("/admin/stats").set("Authorization", `Bearer ${admin.body.token}`)).status, 200);

  const owner = await login("client");
  assert.equal(owner.body.user.role, "client");
  const me = await request(app).get("/auth/me").set("Authorization", `Bearer ${owner.body.token}`);
  assert.equal(me.body.needsPlan, false);
  assert.equal(me.body.needsProfile, false);
  const dash = await request(app).get(`/clients/${owner.body.user.clientId}/dashboard`).set("Authorization", `Bearer ${owner.body.token}`);
  assert.equal(dash.status, 200);

  const team = await login("employee");
  const clients = await request(app).get("/clients").set("Authorization", `Bearer ${team.body.token}`);
  assert.equal(clients.status, 200);
  assert.ok(clients.body.some((c: any) => c.id === owner.body.user.clientId));

  // Signing in again reuses the same accounts.
  await login("client");
  assert.equal((await query("SELECT count(*)::int AS n FROM users")).rows[0].n, 3);
  assert.equal(admin.status, 200);
  assert.equal((await login("nobody")).status, 400);
});

test("with real Google data, test logins need the code and older sessions end", async () => {
  const me = async (t: string) => (await request(app).get("/auth/me").set("Authorization", `Bearer ${t}`)).status;
  const before = (await login("client")).body.token;
  assert.equal(await me(before), 200);
  config.gbpMode = "live";
  try {
    assert.equal(await me(before), 401, "a session from before the switch cannot reach real data");
    assert.equal((await login("client")).status, 403, "off until a code is set");
    config.testLoginCode = "short";
    assert.equal((await login("client", "short")).status, 403);
    config.testLoginCode = "correct-code";
    assert.equal((await login("super_admin")).status, 403);
    assert.equal((await login("super_admin", "wrong")).status, 403);
    const ok = await login("client", "correct-code");
    assert.equal(ok.status, 200);
    assert.equal(await me(ok.body.token), 200);
    config.testLoginCode = "another-code";
    assert.equal(await me(ok.body.token), 401, "changing the code ends old sessions");
  } finally { config.gbpMode = "mock"; config.testLoginCode = ""; }
});
