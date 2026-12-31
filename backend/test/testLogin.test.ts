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
const login = (role: string) => request(app).post("/auth/test-login").send({ role });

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
