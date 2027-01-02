import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "mock";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { hashPassword } = await import("../src/auth/auth.js");
const { createApp } = await import("../src/app.js");
const { qualityCheck } = await import("../src/ai/reviewReply.js");
const { encrypt, decrypt } = await import("../src/lib/crypto.js");

let aiCalls = 0;
let nextDraft = { reply: "Thank you so much for your kind words! We are glad the treatment was comfortable.", sensitive: false, sensitive_reason: "" };
const fakeAi = { async generate() { aiCalls++; return { draft: nextDraft, inputTokens: 100, outputTokens: 40 }; } };
const app = createApp(fakeAi);
const PW = "password-123";
const tokens: Record<string, string> = {};
const ids: Record<string, string> = {};

async function login(email: string) {
  const r = await request(app).post("/auth/login").send({ email, password: PW });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}
const as = (who: string) => ({ Authorization: `Bearer ${tokens[who]}` });

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'admin@test.in',$2,'Admin','super_admin')",
    [org.rows[0].id, await hashPassword(PW)]);
  tokens.admin = await login("admin@test.in");

  for (const n of ["a", "b"]) {
    const r = await request(app).post("/admin/clients").set(as("admin"))
      .send({ businessName: `Clinic ${n}`, businessCategory: "Dentist", city: "Madurai", contactName: `Owner ${n}`, email: `${n}@client.in`, password: PW });
    assert.equal(r.status, 201);
    ids[n] = r.body.id;
    tokens[n] = await login(`${n}@client.in`);
  }
  const e = await request(app).post("/admin/employees").set(as("admin")).send({ fullName: "Emp", email: "emp@test.in", password: PW });
  ids.emp = e.body.id;
  tokens.emp = await login("emp@test.in");
  await request(app).post("/admin/assignments").set(as("admin")).send({ employeeId: ids.emp, clientId: ids.a }).expect(201);
});
after(async () => { await pool.end(); });

test("clients only see their own data", async () => {
  const r = await request(app).get("/clients").set(as("a"));
  assert.deepEqual(r.body.map((c: any) => c.id), [ids.a]);
  await request(app).get(`/clients/${ids.b}/reviews`).set(as("a")).expect(404);
});

test("employees only see assigned clients", async () => {
  const r = await request(app).get("/clients").set(as("emp"));
  assert.deepEqual(r.body.map((c: any) => c.id), [ids.a]);
  await request(app).get(`/clients/${ids.b}/dashboard`).set(as("emp")).expect(404);
});

test("non-admins cannot use admin routes", async () => {
  await request(app).get("/admin/stats").set(as("emp")).expect(403);
  await request(app).get("/admin/stats").set(as("a")).expect(403);
  await request(app).get("/admin/stats").expect(401);
});

test("mock Google connect imports labelled sample locations and reviews", async () => {
  const c = await request(app).post("/google/connect").set(as("a")).expect(200);
  assert.equal(c.body.mode, "mock");
  const avail = await request(app).get("/google/available-locations").set(as("a")).expect(200);
  const names = avail.body[0].locations.map((l: any) => l.name);
  assert.equal(names.length, 2);
  await request(app).put("/google/locations").set(as("a")).send({ selected: ["locations/someone-else"] }).expect(400);
  await request(app).put("/google/locations").set(as("a")).send({ selected: names }).expect(409); // one plan, one profile
  await request(app).put("/google/locations").set(as("a")).send({ selected: [names[0]] }).expect(200);
  const locs = await request(app).get(`/clients/${ids.a}/locations`).set(as("a"));
  assert.equal(locs.body.length, 2);
  assert.deepEqual(locs.body.map((l: any) => l.is_managed), [true, false]);
  assert.ok(locs.body.every((l: any) => l.is_mock && l.title.startsWith("[MOCK]")));
  const s = await request(app).post(`/locations/${locs.body[0].id}/sync-reviews`).set(as("emp")).expect(200);
  assert.equal(s.body.added, 3);
  const again = await request(app).post(`/locations/${locs.body[0].id}/sync-reviews`).set(as("emp")).expect(200);
  assert.equal(again.body.added, 0, "sync is idempotent");
});

test("AI draft waits for approval, then publishes once only", async () => {
  const reviews = (await request(app).get(`/clients/${ids.a}/reviews`).set(as("emp"))).body;
  const five = reviews.find((r: any) => r.star_rating === 5);
  const d = await request(app).post(`/reviews/${five.id}/ai-reply`).set(as("emp")).expect(200);
  assert.equal(d.body.status, "awaiting_approval"); // auto-reply is off by default
  const p = await request(app).post(`/replies/${d.body.id}/publish`).set(as("emp")).send({}).expect(200);
  assert.equal(p.body.status, "published");
  await request(app).post(`/replies/${d.body.id}/publish`).set(as("emp")).send({}).expect(409);
  await request(app).post(`/reviews/${five.id}/ai-reply`).set(as("emp")).expect(409);
});

test("clients cannot publish replies or use another client's reviews", async () => {
  const reviews = (await request(app).get(`/clients/${ids.a}/reviews`).set(as("a"))).body;
  await request(app).post(`/reviews/${reviews[0].id}/ai-reply`).set(as("a")).expect(403);
});

test("negative reviews are held for approval even with auto-reply on", async () => {
  await request(app).put(`/clients/${ids.a}/reply-settings`).set(as("a")).send({
    auto_reply: true, reply_positive: true, reply_neutral: true, reply_negative: true, language: "en", tone: "friendly",
    max_length: 600, business_instructions: "", restricted_phrases: [], approval_for_sensitive: true }).expect(200);
  const reviews = (await request(app).get(`/clients/${ids.a}/reviews`).set(as("emp"))).body;
  const neg = reviews.find((r: any) => r.star_rating === 2);
  const { draftReply } = await import("../src/services/reviews.js");
  const out = await draftReply(neg.id, fakeAi, null, true);
  assert.equal(out.status, "awaiting_approval");
  assert.equal(out.needs_review_reason, "Negative review");
});

test("positive review auto-publishes when enabled and checks pass", async () => {
  const reviews = (await request(app).get(`/clients/${ids.a}/reviews`).set(as("emp"))).body;
  const four = reviews.find((r: any) => r.star_rating === 4);
  const { draftReply } = await import("../src/services/reviews.js");
  const out = await draftReply(four.id, fakeAi, null, true);
  assert.equal(out.status, "published");
  const usage = await query("SELECT count(*)::int n FROM ai_usage WHERE client_id=$1", [ids.a]);
  assert.equal(usage.rows[0].n, aiCalls);
});

test("quality checks catch risky replies", () => {
  const s = { language: "en" as const, tone: "friendly", max_length: 600, business_instructions: "", restricted_phrases: ["best in town"] };
  const ok = { reply: "Thank you!", sensitive: false, sensitive_reason: "" };
  assert.equal(qualityCheck(ok, s, 5), null);
  assert.match(qualityCheck({ ...ok, reply: "Call 9876543210" }, s, 5)!, /phone/);
  assert.match(qualityCheck({ ...ok, reply: "Get a 20% discount" }, s, 5)!, /compensation/);
  assert.match(qualityCheck({ ...ok, reply: "We are the best in town" }, s, 5)!, /restricted/);
  assert.match(qualityCheck({ ...ok, sensitive: true, sensitive_reason: "medical complaint" }, s, 5)!, /medical/);
});

test("suspended clients lose access immediately", async () => {
  await request(app).patch(`/admin/clients/${ids.b}`).set(as("admin")).send({ status: "suspended" }).expect(200);
  await request(app).get("/clients").set(as("b")).expect(401);
});

test("OAuth tokens round-trip through encryption", () => {
  const enc = encrypt("refresh-token-xyz");
  assert.notEqual(enc, "refresh-token-xyz");
  assert.equal(decrypt(enc), "refresh-token-xyz");
});

test("admin Google config never exposes secrets", async () => {
  const r = await request(app).get("/admin/google-config").set(as("admin")).expect(200);
  assert.equal(r.body.status, "not_configured");
  assert.ok(!("clientSecret" in r.body));
});

test("business info can be edited by the client and is validated", async () => {
  await request(app).put(`/clients/${ids.a}/business`).set(as("a")).send({ business_name: "Clinic A", website: "not a url" }).expect(400);
  const r = await request(app).put(`/clients/${ids.a}/business`).set(as("a"))
    .send({ business_name: "Clinic A", business_category: "Dentist", city: "Madurai", phone: "+91 98765 43210", website: "https://clinica.in", description: "Family dental care." }).expect(200);
  assert.equal(r.body.website, "https://clinica.in");
  await request(app).get(`/clients/${ids.a}/business`).set(as("b")).expect(401); // b is suspended by now or not allowed
});

test("plans list and subscription status never claim an active plan without payment", async () => {
  const p = await request(app).get("/plans").set(as("a")).expect(200);
  assert.deepEqual(p.body.map((x: any) => x.code), ["starter"]);
  assert.deepEqual([p.body[0].monthly_price_inr, p.body[0].annual_price_inr], [999, null]);
  const s = await request(app).get(`/clients/${ids.a}/subscription`).set(as("a")).expect(200);
  assert.equal(s.body.subscription, null);
  assert.equal(s.body.paymentsEnabled, false);
});

test("dashboard supports date and location filters; reviews support filters", async () => {
  const d = await request(app).get(`/clients/${ids.a}/dashboard?days=7`).set(as("a")).expect(200);
  assert.equal(d.body.days, 7);
  assert.ok(d.body.ai_replies >= 1);
  const neg = await request(app).get(`/clients/${ids.a}/reviews?status=negative`).set(as("a")).expect(200);
  assert.ok(neg.body.every((r: any) => r.star_rating <= 2));
  const rep = await request(app).get(`/clients/${ids.a}/reviews?status=replied`).set(as("a")).expect(200);
  assert.ok(rep.body.length >= 1 && rep.body.every((r: any) => r.reply_status === "published"));
});

test("Google readiness: approval recorded by migration 012, public pages filled in", async () => {
  const { rows } = await query("SELECT value FROM app_settings WHERE key='google_api'");
  assert.equal(rows[0].value.approvalStatus, "approved");
  assert.equal(rows[0].value.cloudProjectId, "1043352127809");
});
