import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "mock";
process.env.RAZORPAY_KEY_ID = "rzp_live_abc";
process.env.RAZORPAY_KEY_SECRET = "key-secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "hook-secret";

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { bootstrapAdmin } = await import("../src/bootstrap.js");
const { createApp } = await import("../src/app.js");
const app = createApp();
const realFetch = globalThis.fetch;

before(async () => { await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;"); await migrate(); });
after(() => { globalThis.fetch = realFetch; return pool.end(); });

test("an admin is created even after a client has signed up, once, and sees that client", async () => {
  const org = (await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id")).rows[0].id;
  const client = (await query("INSERT INTO clients(organization_id, business_name) VALUES ($1,'First') RETURNING id", [org])).rows[0].id;
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role,client_id) VALUES ($1,'owner@c.in','x','Owner','client',$2)", [org, client]);
  process.env.ADMIN_PASSWORD = "password-123";
  process.env.ADMIN_EMAIL = "Owner@c.in"; // already a client: must not crash the start or take over the account
  await bootstrapAdmin();
  assert.equal((await query("SELECT 1 FROM users WHERE role='super_admin'")).rowCount, 0);
  process.env.ADMIN_EMAIL = "admin@test.in";
  await bootstrapAdmin();
  await bootstrapAdmin();
  assert.equal((await query("SELECT 1 FROM users WHERE role='super_admin'")).rowCount, 1);
  const token = (await request(app).post("/auth/login").send({ email: "admin@test.in", password: "password-123" }).expect(200)).body.token;
  const clients = await request(app).get("/clients").set("Authorization", `Bearer ${token}`).expect(200);
  assert.deepEqual(clients.body.map((c: any) => c.business_name), ["First"]);
});

test("payments health reports the mode and a rejected key without leaking anything", async () => {
  let calls = 0;
  globalThis.fetch = (async () => { calls++; return new Response("{}", { status: 401 }); }) as any;
  const r = await request(app).get("/health/payments").expect(200);
  await request(app).get("/health/payments").expect(200);
  assert.deepEqual(r.body, { mode: "live", keyId: true, keySecret: true, webhookSecret: true, enabled: true, razorpay: "rejected" });
  assert.equal(calls, 1);
  assert.doesNotMatch(r.text, /rzp_|secret-|hook-/);
});
