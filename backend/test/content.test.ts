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
const { checkPost, cleanKeywords, cleanServices } = await import("../src/ai/content.js");
const { runDuePosts } = await import("../src/services/content.js");
const { setProviderForTests } = await import("../src/google/index.js");
const { MockProvider } = await import("../src/google/mockProvider.js");

const okPost = { summary: "This Diwali, give your family a brighter smile. Book a teeth cleaning visit at our Anna Nagar clinic.", cta_type: "BOOK" as const,
  event_title: "", offer_terms: "", image_idea: "A smiling family at the clinic", sensitive: false, sensitive_reason: "" };
let nextPost = { ...okPost };
const seen: any = {};
const fakeContent = {
  async draftPost(b: any, r: any) { seen.post = { b, r }; return { draft: nextPost, inputTokens: 200, outputTokens: 90 }; },
  async suggestKeywords(b: any) {
    seen.keywords = b;
    return { list: { keywords: [
      { keyword: "Root Canal Treatment Madurai", kind: "local" as const, placement: "service" as const, reason: "Local service search" },
      { keyword: "root canal treatment madurai", kind: "local" as const, placement: "service" as const, reason: "duplicate" },
      { keyword: "best dentist in madurai", kind: "local" as const, placement: "post" as const, reason: "superlative" },
      { keyword: "tooth pain relief", kind: "problem" as const, placement: "post" as const, reason: "Problem search" },
    ] }, inputTokens: 300, outputTokens: 120 };
  },
  async suggestServices(_b: any, existing: string[]) {
    seen.existing = existing;
    return { ideas: { services: [
      { name: "Teeth cleaning", description: "Already listed", reason: "dup" },
      { name: "Dental implants", description: "Fixed replacement for missing teeth.", reason: "Common for dentists" },
      { name: "Braces", description: "Call 9876543210 to book.", reason: "has phone" },
    ] }, inputTokens: 250, outputTokens: 100 };
  },
};
const fakeReplyAi = { async generate() { return { draft: { reply: "Thanks!", sensitive: false, sensitive_reason: "" }, inputTokens: 1, outputTokens: 1 }; } };
const app = createApp(fakeReplyAi, fakeContent);
const PW = "password-123";
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const as = (who: string) => ({ Authorization: `Bearer ${tok[who]}` });
async function login(email: string) { return (await request(app).post("/auth/login").send({ email, password: PW }).expect(200)).body.token as string; }

before(async () => {
  setProviderForTests(new MockProvider());
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'admin@test.in',$2,'Admin','super_admin')", [org.rows[0].id, await hashPassword(PW)]);
  tok.admin = await login("admin@test.in");
  for (const n of ["a", "b"]) {
    const r = await request(app).post("/admin/clients").set(as("admin"))
      .send({ businessName: `Clinic ${n}`, businessCategory: "Dentist", city: "Madurai", contactName: `Owner ${n}`, email: `${n}@client.in`, password: PW }).expect(201);
    ids[n] = r.body.id;
    tok[n] = await login(`${n}@client.in`);
  }
  await request(app).post("/google/connect").set(as("a")).expect(200);
  const avail = await request(app).get("/google/available-locations").set(as("a")).expect(200);
  await request(app).put("/google/locations").set(as("a")).send({ selected: avail.body[0].locations.map((l: any) => l.name) }).expect(200);
  const locs = await request(app).get(`/clients/${ids.a}/locations`).set(as("a")).expect(200);
  ids.loc = locs.body.find((l: any) => l.is_managed).id;
});
after(async () => { setProviderForTests(null); await pool.end(); });

test("post checks catch contact details, claims, invented prices and restricted phrases", () => {
  assert.equal(checkPost(okPost, "diwali cleaning", []), null);
  assert.match(checkPost({ ...okPost, summary: "Call 9876543210 today" }, "", [])!, /phone/);
  assert.match(checkPost({ ...okPost, summary: "Guaranteed results for every patient" }, "", [])!, /guarantee/);
  assert.match(checkPost({ ...okPost, summary: "Cleaning now only ₹499!" }, "diwali cleaning offer", [])!, /price/);
  assert.equal(checkPost({ ...okPost, summary: "Cleaning now only ₹499!" }, "cleaning offer at Rs 499", []), null);
  assert.match(checkPost({ ...okPost, summary: "We are cheap and fast" }, "", ["cheap"])!, /restricted/);
  assert.match(checkPost({ ...okPost, sensitive: true, sensitive_reason: "Misleading ask" }, "", [])!, /Misleading/);
});

test("keyword and service cleaners drop duplicates, superlatives and contact details", () => {
  const k = cleanKeywords([
    { keyword: " Teeth Whitening ", kind: "service", placement: "service", reason: "" },
    { keyword: "teeth whitening", kind: "service", placement: "service", reason: "" },
    { keyword: "No.1 dentist", kind: "local", placement: "post", reason: "" },
  ]);
  assert.deepEqual(k.map((x) => x.keyword), ["teeth whitening"]);
  const s = cleanServices([{ name: "Braces", description: "Visit www.x.in", reason: "" }, { name: "Implants", description: "Fixed teeth.", reason: "" }], ["implants"]);
  assert.equal(s.length, 0);
});

test("AI post draft uses business facts, is saved as a draft, and records AI usage", async () => {
  const r = await request(app).post(`/clients/${ids.a}/posts/ai-draft`).set(as("a"))
    .send({ locationId: ids.loc, topicType: "STANDARD", brief: "Diwali teeth cleaning reminder" }).expect(201);
  assert.equal(r.body.status, "draft");
  assert.equal(r.body.source, "ai");
  assert.equal(r.body.needs_review_reason, null);
  assert.equal(r.body.cta_type, "CALL"); // no https website on file, so Book falls back to Call
  assert.equal(seen.post.b.businessName, "Clinic a");
  const usage = await query("SELECT count(*)::int AS n FROM ai_usage WHERE feature='post_draft'");
  assert.equal(usage.rows[0].n, 1);
  ids.post = r.body.id;
});

test("other clients cannot see or touch the post", async () => {
  await request(app).put(`/posts/${ids.post}`).set(as("b")).send({ summary: "hack" }).expect(404);
  await request(app).post(`/clients/${ids.b}/posts/ai-draft`).set(as("b")).send({ locationId: ids.loc, brief: "steal location" }).expect(404);
  const list = await request(app).get(`/clients/${ids.b}/posts`).set(as("b")).expect(200);
  assert.equal(list.body.length, 0);
});

test("a flagged AI draft cannot be published without approval", async () => {
  nextPost = { ...okPost, summary: "Teeth cleaning at only ₹199 this week!" };
  const r = await request(app).post(`/clients/${ids.a}/posts/ai-draft`).set(as("a")).send({ locationId: ids.loc, brief: "cleaning offer" }).expect(201);
  assert.match(r.body.needs_review_reason, /price/);
  const blocked = await request(app).post(`/posts/${r.body.id}/publish`).set(as("a")).send({}).expect(409);
  assert.match(blocked.body.error, /review/);
  const ok = await request(app).post(`/posts/${r.body.id}/publish`).set(as("a")).send({ approve: true }).expect(200);
  assert.equal(ok.body.status, "published");
  assert.match(ok.body.google_post_name, /localPosts\/mock-/);
  nextPost = { ...okPost };
});

test("editing a post clears the flag; offers need dates; button links must be https", async () => {
  await request(app).put(`/posts/${ids.post}`).set(as("a")).send({ cta_url: "http://insecure.in" }).expect(400);
  await request(app).put(`/posts/${ids.post}`).set(as("a")).send({ topic_type: "OFFER", event_title: "Diwali cleaning offer", cta_url: "https://clinic.in/book" }).expect(200);
  const noDates = await request(app).post(`/posts/${ids.post}/publish`).set(as("a")).send({}).expect(400);
  assert.match(noDates.body.error, /date/);
  await request(app).put(`/posts/${ids.post}`).set(as("a"))
    .send({ event_start: "2026-10-20T09:00:00+05:30", event_end: "2026-10-30T20:00:00+05:30" }).expect(200);
});

test("scheduled posts are published by the scheduler at their time, once", async () => {
  const at = new Date(Date.now() + 3600_000).toISOString();
  const s = await request(app).post(`/posts/${ids.post}/publish`).set(as("a")).send({ scheduledAt: at }).expect(200);
  assert.equal(s.body.status, "scheduled");
  assert.deepEqual(await runDuePosts(new Date()), { published: 0, failed: 0 });
  const dash = await request(app).get(`/clients/${ids.a}/dashboard`).set(as("a")).expect(200);
  assert.equal(dash.body.scheduled_posts, 1);
  assert.deepEqual(await runDuePosts(new Date(Date.now() + 2 * 3600_000)), { published: 1, failed: 0 });
  assert.deepEqual(await runDuePosts(new Date(Date.now() + 2 * 3600_000)), { published: 0, failed: 0 });
  const p = (await query("SELECT status, google_post_name FROM posts WHERE id=$1", [ids.post])).rows[0];
  assert.equal(p.status, "published");
  await request(app).put(`/posts/${ids.post}`).set(as("a")).send({ summary: "changed" }).expect(409);
  await request(app).delete(`/posts/${ids.post}`).set(as("a")).expect(409);
});

test("once the server uses real Google, sample-location posts are never sent", async () => {
  const c = await request(app).post(`/clients/${ids.a}/posts`).set(as("a")).send({ locationId: ids.loc, summary: "Free dental check-up camp this Sunday at our Anna Nagar clinic." }).expect(201);
  await request(app).post(`/posts/${c.body.id}/publish`).set(as("a")).send({ scheduledAt: new Date(Date.now() + 3600_000).toISOString() }).expect(200);
  const live = Object.create(new MockProvider(), { mode: { value: "live" } });
  setProviderForTests(live);
  try {
    assert.deepEqual(await runDuePosts(new Date(Date.now() + 2 * 3600_000)), { published: 0, failed: 0 });
    assert.equal((await query("SELECT status FROM posts WHERE id=$1", [c.body.id])).rows[0].status, "scheduled");
    await request(app).post(`/posts/${c.body.id}/unschedule`).set(as("a")).expect(200);
    const r = await request(app).post(`/posts/${c.body.id}/publish`).set(as("a")).send({}).expect(409);
    assert.match(r.body.error, /sample location/);
  } finally { setProviderForTests(null); }
  await request(app).delete(`/posts/${c.body.id}`).set(as("a")).expect(200);
});

test("manual posts can be created, unscheduled and deleted", async () => {
  const c = await request(app).post(`/clients/${ids.a}/posts`).set(as("a")).send({ locationId: ids.loc, summary: "New clinic timings from Monday: 9 am to 8 pm." }).expect(201);
  await request(app).post(`/posts/${c.body.id}/publish`).set(as("a")).send({ scheduledAt: new Date(Date.now() + 86_400_000).toISOString() }).expect(200);
  const u = await request(app).post(`/posts/${c.body.id}/unschedule`).set(as("a")).expect(200);
  assert.equal(u.body.status, "draft");
  await request(app).delete(`/posts/${c.body.id}`).set(as("a")).expect(200);
  const f = await request(app).get(`/clients/${ids.a}/posts?status=published`).set(as("a")).expect(200);
  assert.equal(f.body.length, 2);
});

test("keyword assistant stores cleaned suggestions; only selected ones feed the AI", async () => {
  const r = await request(app).post(`/clients/${ids.a}/keywords/suggest`).set(as("a")).expect(200);
  assert.deepEqual(r.body.map((k: any) => k.keyword).sort(), ["root canal treatment madurai", "tooth pain relief"]);
  assert.ok(r.body.every((k: any) => !k.selected));
  const root = r.body.find((k: any) => k.keyword.startsWith("root"));
  const s = await request(app).put(`/clients/${ids.a}/keywords`).set(as("a")).send({ selected: [root.id], add: ["Kids Dentist Madurai"] }).expect(200);
  assert.deepEqual(s.body.filter((k: any) => k.selected).map((k: any) => k.keyword).sort(), ["kids dentist madurai", "root canal treatment madurai"]);
  await request(app).post(`/clients/${ids.a}/posts/ai-draft`).set(as("a")).send({ locationId: ids.loc, brief: "kids dental camp" }).expect(201);
  assert.deepEqual(seen.post.b.keywords, ["kids dentist madurai", "root canal treatment madurai"]);
  await request(app).put(`/clients/${ids.a}/keywords`).set(as("b")).send({ selected: [] }).expect(404);
});

test("services: read from Google, AI suggestions skip existing ones, save writes back to Google", async () => {
  const g = await request(app).get(`/locations/${ids.loc}/services`).set(as("a")).expect(200);
  assert.equal(g.body.primaryCategory.displayName, "Dentist");
  assert.deepEqual(g.body.services.map((s: any) => s.displayName), ["Teeth cleaning", "Root canal treatment"]);
  const sug = await request(app).post(`/locations/${ids.loc}/services/suggest`).set(as("a")).expect(200);
  assert.deepEqual(seen.existing, ["Teeth cleaning", "Root canal treatment"]);
  assert.deepEqual(sug.body.suggestions.map((s: any) => s.name), ["Dental implants"]);
  await request(app).put(`/locations/${ids.loc}/services`).set(as("a"))
    .send({ services: [{ displayName: "Implants" }, { displayName: "implants" }] }).expect(400);
  const saved = await request(app).put(`/locations/${ids.loc}/services`).set(as("a")).send({ services: [
    { displayName: "Teeth cleaning", description: "Scaling and polishing." },
    { displayName: "Dental implants", description: "Fixed replacement for missing teeth." },
  ] }).expect(200);
  assert.deepEqual(saved.body.services.map((s: any) => s.displayName), ["Teeth cleaning", "Dental implants"]);
  assert.equal(saved.body.services[1].category, "categories/gcid:dentist");
  const cached = await query("SELECT count(*)::int AS n FROM location_services WHERE location_id=$1", [ids.loc]);
  assert.equal(cached.rows[0].n, 2);
  await request(app).get(`/locations/${ids.loc}/services`).set(as("b")).expect(404);
  const audit = await query("SELECT count(*)::int AS n FROM audit_logs WHERE action='services_updated'");
  assert.equal(audit.rows[0].n, 1);
});
