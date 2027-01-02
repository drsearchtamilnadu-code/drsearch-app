import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "live";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { hashPassword, signToken } = await import("../src/auth/auth.js");
const { saveTokens } = await import("../src/services/googleAuth.js");
const { setProviderForTests } = await import("../src/google/index.js");
const { GoogleProvider } = await import("../src/google/googleProvider.js");
const { GoogleApiError } = await import("../src/google/provider.js");
const { placesRankApi } = await import("../src/google/ranking.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");

const day = (ago: number) => new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10);
const g = { revoked: [] as string[], metricsFail: null as null | GoogleApiError, metricCalls: 0, rankCalls: 0, rankOn: true };
setProviderForTests({
  mode: "live", revoke: async (t: string) => { g.revoked.push(t); },
  listLocations: async () => [{ name: "locations/1", title: "Shed Work", locality: "Madurai", verified: true }, { name: "locations/2", title: "Sri Enterprises", category: "Supplier", address: "Arasur Road", locality: "Coimbatore", verified: true }, { name: "locations/3", title: "Third", verified: true }],
  listReviews: async () => [{ name: "r1", starRating: 5, createTime: new Date().toISOString() }],
  getPhotos: async () => ({ logoUrl: "https://lh3.googleusercontent.com/logo", coverUrl: "javascript:alert(1)" }),
  getPlace: async () => ({ placeId: "P1", latitude: 9.9, longitude: 78.1, locality: "Madurai" }),
  // 10 a day in the newest 30 reported days, 5 a day in the 30 before. Google's last report is 3 days old.
  getDailyMetrics: async () => { g.metricCalls++; if (g.metricsFail) throw g.metricsFail; return Array.from({ length: 60 }, (_, i) => ({ day: day(i + 3), impressions: i < 30 ? 10 : 5, calls: i < 30 ? 1 : 2, directions: 0, websiteClicks: 0 })); },
} as any);
const ranks = { enabled: () => g.rankOn, position: async (k: string) => { g.rankCalls++; return k === "shed work" ? 2 : null; } };
const app = createApp({} as any, {} as any, { ranks });
const PW = "password-123";
let org = "", first = "", user = "", account = "", token = "", admin = "", second = "";
const h = () => ({ Authorization: `Bearer ${token}` });
const me = async () => (await request(app).get("/auth/me").set(h()).expect(200)).body;
const pay = (id: string) => query("INSERT INTO subscriptions(client_id, plan_code, billing_cycle, status, provider, current_period_end) VALUES ($1,'starter','monthly','active','manual',now()+interval '30 days')", [id]);

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  org = (await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id")).rows[0].id;
  first = (await query("INSERT INTO clients(organization_id, business_name, requires_payment, signup_source) VALUES ($1,'Shed Work',true,'google') RETURNING id", [org])).rows[0].id;
  user = (await query("INSERT INTO users(organization_id,email,password_hash,full_name,role,client_id,phone) VALUES ($1,'c@x.in',$2,'C','client',$3,'+919080886965') RETURNING id", [org, await hashPassword(PW), first])).rows[0].id;
  const a = (await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'a@x.in','x','A','super_admin') RETURNING id", [org])).rows[0].id;
  admin = signToken({ id: a, role: "super_admin", organizationId: org, clientId: null });
  account = (await query("INSERT INTO google_accounts(client_id, google_account_name, display_name) VALUES ($1,'accounts/9','Group') RETURNING id", [first])).rows[0].id;
  await saveTokens(account, { accessToken: "at", refreshToken: "rt", expiresAt: new Date(Date.now() + 3600_000) });
  token = signToken({ id: user, role: "client", organizationId: org, clientId: first });
  await pay(first);
});
beforeEach(() => { g.metricsFail = null; });
after(async () => { setProviderForTests(null); await pool.end(); });

test("one plan covers one profile, also after it is switched off or Google is disconnected", async () => {
  const put = (selected: string[]) => request(app).put("/google/locations").set(h()).send({ selected });
  await request(app).post("/businesses").set(h()).send({ accountId: account, locationName: "locations/2" }).expect(409); // the plan has no business yet
  await put(["locations/1", "locations/2"]).expect(409);
  await put(["locations/1"]).expect(200);
  assert.match((await put(["locations/2"]).expect(409)).body.error, /one Google Business Profile/);
  assert.equal((await query("SELECT count(*)::int n FROM business_locations WHERE is_managed")).rows[0].n, 1, "a refused save changes nothing");
  await put([]).expect(200);
  await put(["locations/2"]).expect(409);
  await put(["locations/1"]).expect(200);
  const states = (await request(app).get("/google/available-locations").set(h()).expect(200)).body[0].locations.map((l: any) => l.state);
  assert.deepEqual(states, ["selected", "needs_plan", "needs_plan"]);
});

test("a client who already had two profiles keeps both, but can't add a third", async () => {
  await query("INSERT INTO plan_profiles(client_id, google_location_name) VALUES ($1,'locations/2')", [first]);
  await request(app).put("/google/locations").set(h()).send({ selected: ["locations/1", "locations/2"] }).expect(200);
  await request(app).put("/google/locations").set(h()).send({ selected: ["locations/1", "locations/2", "locations/3"] }).expect(409);
  await request(app).put("/google/locations").set(h()).send({ selected: ["locations/1"] }).expect(200);
  await query("DELETE FROM plan_profiles WHERE google_location_name='locations/2'");
});

test("another profile becomes a business with its own plan at the normal price", async () => {
  await request(app).post("/businesses").set(h()).send({ accountId: account, locationName: "locations/99" }).expect(400);
  const two = await Promise.all([0, 1].map(() => request(app).post("/businesses").set(h()).send({ accountId: account, locationName: "locations/2" })));
  assert.deepEqual(two.map((r) => r.status).sort(), [201, 409], "a double tap adds it once");
  second = two.find((r) => r.status === 201)!.body.id;
  const m = await me();
  assert.equal(m.client_id, second);
  assert.equal(m.needsPlan, true);
  assert.equal(m.needsProfile, false);
  await request(app).get(`/clients/${second}/dashboard`).set(h()).expect(402);
  await request(app).post("/businesses").set(h()).send({ accountId: account, locationName: "locations/3" }).expect(402);
  const price = (await request(app).get("/billing/options").set(h()).expect(200)).body;
  assert.deepEqual([price.priceInr, price.trialPriceInr, price.trialDays], [999, null, null]);
  const list = (await request(app).get("/businesses").set(h()).expect(200)).body;
  assert.deepEqual(list.map((b: any) => [b.business_name, b.current, b.needs_plan, b.can_remove]), [["Sri Enterprises", true, true, true], ["Shed Work", false, false, false]]);
});

test("switching opens the other business; someone else's business stays closed", async () => {
  const other = (await query("INSERT INTO clients(organization_id, business_name) VALUES ($1,'Not theirs') RETURNING id", [org])).rows[0].id;
  await request(app).post(`/businesses/${other}/switch`).set(h()).expect(404);
  await request(app).delete(`/businesses/${other}`).set(h()).expect(404);
  await request(app).post(`/businesses/${first}/switch`).set(h()).expect(200);
  assert.equal((await me()).needsPlan, false);
  await request(app).get(`/clients/${first}/dashboard`).set(h()).expect(200);
  await request(app).get(`/clients/${second}/dashboard`).set(h()).expect(404);
  const l = (await request(app).get("/google/available-locations").set(h()).expect(200)).body[0].locations[1];
  assert.deepEqual([l.state, l.businessId], ["other", second]);
  await request(app).put("/google/locations").set(h()).send({ selected: ["locations/2"] }).expect(409);
});

test("dashboard numbers: fair comparison, reviews read the first time, safe picture links, ranking", async () => {
  const get = () => request(app).get(`/clients/${first}/insights?days=30`).set(h()).expect(200);
  const a = (await get()).body;
  assert.equal(a.performance.status, "ok");
  assert.equal(a.performance.until, day(3));
  assert.deepEqual([a.performance.impressions, a.performance.calls], [300, 30]);
  assert.deepEqual([a.performance.previous.impressions, a.performance.previous.calls], [150, 60]);
  assert.equal(a.ranking.status, "no_keywords");
  assert.equal(a.first_reviews_read, true);
  const l = (await request(app).get(`/clients/${first}/locations`).set(h()).expect(200)).body.find((x: any) => x.is_managed);
  assert.deepEqual([l.logo_url, l.cover_url, l.locality], ["https://lh3.googleusercontent.com/logo", null, "Madurai"]);

  await query("INSERT INTO keyword_suggestions(client_id, keyword, kind, placement, selected) VALUES ($1,'Shed work','service','post',true),($1,'roofing','service','post',true),($1,'not chosen','service','post',false)", [first]);
  const b = (await get()).body;
  assert.equal(b.ranking.best, 2);
  assert.deepEqual(b.ranking.keywords.map((k: any) => [k.keyword, k.position]), [["shed work", 2], ["roofing", null]]);
  await get();
  assert.equal(g.metricCalls, 1, "Google is asked at most every 6 hours");
  assert.equal(g.rankCalls, 2, "each keyword is checked once a day");
  assert.equal((await request(app).get(`/clients/${first}/dashboard`).set(h()).expect(200)).body.total_reviews, 1);
});

test("a switched-off Performance API shows a reason, no numbers, and leaves the connection alone", async () => {
  await query("DELETE FROM location_daily_metrics"); await query("UPDATE business_locations SET metrics_due_at=NULL"); g.rankOn = false;
  g.metricsFail = new GoogleApiError(403, '{"reason":"SERVICE_DISABLED"}');
  const r = (await request(app).get(`/clients/${first}/insights`).set(h()).expect(200)).body;
  assert.deepEqual(r.performance, { status: "not_set_up" });
  assert.deepEqual(r.ranking, { status: "not_set_up" });
  assert.deepEqual((await query("SELECT DISTINCT status FROM google_accounts")).rows, [{ status: "connected" }]);
});

test("disconnecting one business keeps Google's permission while another uses it", async () => {
  await request(app).post("/google/disconnect").set(h()).expect(200);
  assert.deepEqual(g.revoked, []);
  assert.equal((await query("SELECT count(*)::int n FROM oauth_tokens")).rows[0].n, 1);
});

test("suspending one business moves the person to another; suspending all stops them", async () => {
  const patch = (id: string, status: string) => request(app).patch(`/admin/clients/${id}`).set({ Authorization: `Bearer ${admin}` }).send({ status }).expect(200);
  await patch(first, "suspended");
  assert.equal((await me()).client_id, second);
  await request(app).post(`/businesses/${first}/switch`).set(h()).expect(403);
  await patch(second, "suspended");
  await request(app).get("/auth/me").set(h()).expect(401);
  await patch(first, "active");
  assert.equal((await me()).client_id, first);
  await patch(second, "active");
});

test("an unpaid business can be removed, a paid one or the last one can't", async () => {
  await request(app).post(`/businesses/${second}/switch`).set(h()).expect(200);
  await request(app).delete(`/businesses/${first}`).set(h()).expect(409);
  await request(app).delete(`/businesses/${second}`).set(h()).expect(200);
  assert.equal((await me()).client_id, first, "the person's account is still there");
  await request(app).delete(`/businesses/${first}`).set(h()).expect(409);
});

test("admin can let a client choose another profile on the same plan", async () => {
  const url = `/admin/clients/${first}/release-profile`;
  await request(app).post(url).set(h()).expect(403);
  await request(app).post(url).set({ Authorization: `Bearer ${admin}` }).expect(200);
  assert.equal((await query("SELECT count(*)::int n FROM plan_profiles WHERE client_id=$1", [first])).rows[0].n, 0);
});

test("deleting the account deletes all of the person's businesses", async () => {
  const extra = (await query("INSERT INTO clients(organization_id, business_name) VALUES ($1,'Extra') RETURNING id", [org])).rows[0].id;
  await query("INSERT INTO client_members(user_id, client_id) VALUES ($1,$2)", [user, extra]);
  await request(app).post("/account/delete").set(h()).send({ password: PW }).expect(200);
  assert.equal((await query("SELECT count(*)::int n FROM clients WHERE id = ANY($1::uuid[])", [[first, extra]])).rows[0].n, 0);
});

test("live provider and ranking read Google's answers", async () => {
  const real = globalThis.fetch;
  const urls: string[] = []; const bodies: any[] = [];
  const replies: any[] = [];
  globalThis.fetch = (async (u: string, init: any) => { urls.push(String(u)); bodies.push(init?.body ? JSON.parse(init.body) : null); return new Response(JSON.stringify(replies.shift()), { status: 200 }); }) as any;
  try {
    const p = new GoogleProvider();
    const date = { year: 2026, month: 12, day: 5 };
    replies.push({ multiDailyMetricTimeSeries: [{ dailyMetricTimeSeries: [
      { dailyMetric: "BUSINESS_IMPRESSIONS_MOBILE_MAPS", timeSeries: { datedValues: [{ date, value: "7" }] } },
      { dailyMetric: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", timeSeries: { datedValues: [{ date, value: "3" }] } },
      { dailyMetric: "CALL_CLICKS", timeSeries: { datedValues: [{ date }] } }] }] });
    assert.deepEqual(await p.getDailyMetrics("t", "locations/1", "2026-12-01", "2026-12-31"), [{ day: "2026-12-05", impressions: 10, calls: 0, directions: 0, websiteClicks: 0 }]);
    const q = new URL(urls[0]!).searchParams;
    assert.equal(q.getAll("dailyMetrics").length, 7);
    assert.deepEqual([q.get("dailyRange.start_date.day"), q.get("dailyRange.end_date.month")], ["1", "12"]);
    replies.push({ mediaItems: [{ mediaFormat: "PHOTO", locationAssociation: { category: "COVER" }, googleUrl: "https://c" }, { mediaFormat: "PHOTO", locationAssociation: { category: "PROFILE" }, googleUrl: "https://l" }] });
    assert.deepEqual(await p.getPhotos("t", "accounts/9", "locations/1"), { logoUrl: "https://l", coverUrl: "https://c" });
    config.mapsApiKey = "k";
    replies.push({ places: Array.from({ length: 20 }, (_, i) => ({ id: `x${i}` })), nextPageToken: "n" }, { places: [{ id: "y" }, { id: "ME" }] });
    assert.equal(await placesRankApi.position("shed", { placeId: "ME", latitude: 9, longitude: 78 }), 22);
    assert.equal(bodies.at(-1).pageToken, "n");
  } finally { globalThis.fetch = real; config.mapsApiKey = ""; }
});
