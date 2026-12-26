import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "mock";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON = "{}";

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { hashPassword } = await import("../src/auth/auth.js");
const { createApp } = await import("../src/app.js");
const { normalizeIndianMobile } = await import("../src/services/signup.js");

const fakeAi = { async generate() { return { draft: { reply: "Thanks!", sensitive: false, sensitive_reason: "" }, inputTokens: 1, outputTokens: 1 }; } };
const people: Record<string, { sub: string; email: string; name: string }> = {
  "tok-ravi": { sub: "g-1", email: "ravi@gmail.com", name: "Ravi Kumar" },
  "tok-meena": { sub: "g-2", email: "meena@gmail.com", name: "Meena" },
  "tok-staffclient": { sub: "g-3", email: "old@c.in", name: "Old Client" },
};
const { HttpError } = await import("../src/lib/http.js");
const verifyGoogle = async (t: string) => { const p = people[t.replace(/x+$/, "")]; if (!p) throw new HttpError(401, "bad"); return p; };
const purchases: Record<string, any> = {};
const acked: string[] = [];
const play = {
  async get(token: string) { const p = purchases[token]; if (!p) throw new Error("not found"); return p; },
  async acknowledge(_id: string, token: string) { acked.push(token); },
};
const app = createApp(fakeAi as any, undefined, { verifyGoogle, play });
const pad = (t: string) => t.padEnd(24, "x");
const google = (t: string) => request(app).post("/auth/google").send({ idToken: pad(t) });
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
let ravi = ""; let raviUser: any;

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'admin@test.in',$2,'Admin','super_admin')", [org.rows[0].id, await hashPassword("password-123")]);
  const admin = (await request(app).post("/auth/login").send({ email: "admin@test.in", password: "password-123" })).body.token;
  await request(app).post("/admin/clients").set(bearer(admin))
    .send({ businessName: "Old Shop", businessCategory: "Bakery", city: "Chennai", contactName: "Old", email: "old@c.in", password: "password-123" }).expect(201);
});
after(() => pool.end());

test("Indian mobile numbers are normalised", () => {
  assert.equal(normalizeIndianMobile("90808 86965"), "+919080886965");
  assert.equal(normalizeIndianMobile("+91-9080886965"), "+919080886965");
  assert.equal(normalizeIndianMobile("09080886965"), "+919080886965");
  assert.equal(normalizeIndianMobile("1234567890"), null);
  assert.equal(normalizeIndianMobile("98765"), null);
});

test("Google sign-in creates a client that must add a mobile number and pay", async () => {
  const r = await google("tok-ravi").expect(200);
  assert.equal(r.body.created, true);
  assert.equal(r.body.user.role, "client");
  assert.equal(r.body.user.needsProfile, true);
  assert.equal(r.body.user.needsPlan, true);
  ravi = r.body.token; raviUser = r.body.user;
  const again = await google("tok-ravi").expect(200);
  assert.equal(again.body.created, false);
  assert.equal(again.body.user.id, raviUser.id);
  await request(app).post("/auth/google").send({ idToken: pad("tok-unknown") }).expect(401);
});

test("unpaid client is blocked from the dashboard until the plan runs", async () => {
  await request(app).get(`/clients/${raviUser.clientId}/dashboard`).set(bearer(ravi)).expect(403);
  await request(app).put("/account/profile").set(bearer(ravi)).send({ fullName: "Ravi Kumar", businessName: "Ravi Sweets", phone: "12345" }).expect(400);
  const p = await request(app).put("/account/profile").set(bearer(ravi)).send({ fullName: "Ravi Kumar", businessName: "Ravi Sweets", city: "Madurai", phone: "9080886965" }).expect(200);
  assert.equal(p.body.phone, "+919080886965");
  assert.equal(p.body.needsProfile, false);
  const c = await query("SELECT phone, business_name, city FROM clients WHERE id=$1", [raviUser.clientId]);
  assert.deepEqual(c.rows[0], { phone: "+919080886965", business_name: "Ravi Sweets", city: "Madurai" });
  await request(app).get(`/clients/${raviUser.clientId}/dashboard`).set(bearer(ravi)).expect(402);
  await request(app).get(`/clients/${raviUser.clientId}/posts`).set(bearer(ravi)).expect(402);
  await request(app).get(`/clients/${raviUser.clientId}/subscription`).set(bearer(ravi)).expect(200);
  await request(app).get("/plans").set(bearer(ravi)).expect(200);
  await request(app).get("/billing/options").set(bearer(ravi)).expect(200);
});

test("Google Play purchase: checked with Google, tied to the account, acknowledged, then dashboard opens", async () => {
  purchases.tokA = { state: "SUBSCRIPTION_STATE_ACTIVE", productId: "drsearch_plan_999", expiry: new Date(Date.now() + 30 * 864e5).toISOString(), accountId: raviUser.id, acknowledged: false, test: true };
  purchases.tokB = { ...purchases.tokA, accountId: "someone-else" };
  await request(app).post("/billing/play/verify").set(bearer(ravi)).send({ productId: "other", purchaseToken: "tokA-long-enough" }).expect(400);
  purchases["tokB-long-enough"] = purchases.tokB;
  await request(app).post("/billing/play/verify").set(bearer(ravi)).send({ productId: "drsearch_plan_999", purchaseToken: "tokB-long-enough" }).expect(403);
  purchases["tokA-long-enough"] = purchases.tokA;
  const v = await request(app).post("/billing/play/verify").set(bearer(ravi)).send({ productId: "drsearch_plan_999", purchaseToken: "tokA-long-enough" }).expect(200);
  assert.equal(v.body.active, true);
  assert.deepEqual(acked, ["tokA-long-enough"]);
  await request(app).get(`/clients/${raviUser.clientId}/dashboard`).set(bearer(ravi)).expect(200);
  const me = await request(app).get("/auth/me").set(bearer(ravi)).expect(200);
  assert.equal(me.body.needsPlan, false);
  // A second plan through Razorpay is refused while this one runs.
  await request(app).post("/pay/subscribe").set(bearer(ravi)).send({ plan: "starter", cycle: "monthly" }).expect(409);
  // Another account can't claim the same purchase token.
  const meena = (await google("tok-meena").expect(200)).body.token;
  await request(app).put("/account/profile").set(bearer(meena)).send({ fullName: "Meena", phone: "9876543210" }).expect(200);
  purchases["tokA-long-enough"] = { ...purchases.tokA, accountId: null };
  await request(app).post("/billing/play/verify").set(bearer(meena)).send({ productId: "drsearch_plan_999", purchaseToken: "tokA-long-enough" }).expect(403);
});

test("Play notification updates the plan; expiry locks the dashboard again", async () => {
  process.env.PLAY_RTDN_SECRET = "";
  purchases["tokA-long-enough"] = { ...purchases.tokA, state: "SUBSCRIPTION_STATE_EXPIRED" };
  const body = { message: { data: Buffer.from(JSON.stringify({ packageName: "in.drsearch.app", subscriptionNotification: { purchaseToken: "tokA-long-enough" } })).toString("base64") } };
  await request(app).post("/webhooks/google-play?secret=wrong").send(body).expect(401);
  const { config } = await import("../src/config.js");
  config.play.rtdnSecret = "s3cret";
  await request(app).post("/webhooks/google-play?secret=s3cret").send(body).expect(200);
  await request(app).get(`/clients/${raviUser.clientId}/dashboard`).set(bearer(ravi)).expect(402);
});

test("existing staff-added client links Google sign-in and is not asked to pay", async () => {
  const r = await google("tok-staffclient").expect(200);
  assert.equal(r.body.created, false);
  assert.equal(r.body.user.needsPlan, false);
  assert.equal(r.body.user.needsProfile, false);
});

test("Google account deletes with DELETE instead of a password", async () => {
  await request(app).post("/account/delete").set(bearer(ravi)).send({ confirm: "nope" }).expect(401);
  await request(app).post("/account/delete").set(bearer(ravi)).send({ confirm: "DELETE" }).expect(200);
  await request(app).get("/auth/me").set(bearer(ravi)).expect(401);
});
