import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "live";
process.env.GOOGLE_OAUTH_CLIENT_ID = "cid"; process.env.GOOGLE_OAUTH_CLIENT_SECRET = "secret";
process.env.GOOGLE_OAUTH_REDIRECT_URL = "https://api.example.in/google/oauth/callback";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 9).toString("base64");

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { hashPassword, signToken } = await import("../src/auth/auth.js");
const { createApp } = await import("../src/app.js");
const { setProviderForTests } = await import("../src/google/index.js");
const { GoogleApiError } = await import("../src/google/provider.js");
const { withGoogle, getAccessToken } = await import("../src/services/googleAuth.js");
const { syncDueReviews, syncLocationReviews } = await import("../src/services/reviews.js");
const jwt = (await import("jsonwebtoken")).default;

/** Fake live Google: every behaviour is controlled per test. */
const g = {
  refreshCalls: 0, revoked: [] as string[], refreshFails: null as null | GoogleApiError,
  listFails: [] as GoogleApiError[], exchangeFails: null as null | GoogleApiError, reviews: [] as any[], reviewsFail: null as null | GoogleApiError, replies: 0, locations: [{ name: "locations/1", title: "Real Clinic" }, { name: "locations/2", title: "Branch" }],
};
setProviderForTests({
  mode: "live",
  authUrl: (state: string) => `https://accounts.google.com/o/oauth2/v2/auth?state=${state}`,
  exchangeCode: async () => { if (g.exchangeFails) throw g.exchangeFails; return { accessToken: "at-1", refreshToken: "rt-1", expiresAt: new Date(Date.now() + 3600_000) }; },
  refreshAccessToken: async () => { g.refreshCalls++; if (g.refreshFails) throw g.refreshFails; return { accessToken: `at-r${g.refreshCalls}`, expiresAt: new Date(Date.now() + 3600_000) }; },
  revoke: async (t: string) => { g.revoked.push(t); },
  listAccounts: async () => [{ name: "accounts/9", displayName: "Real Group" }],
  listLocations: async () => { const f = g.listFails.shift(); if (f) throw f; return g.locations; },
  listReviews: async () => { if (g.reviewsFail) throw g.reviewsFail; return g.reviews; },
  replyToReview: async () => { g.replies++; return { ok: true as const, raw: {} }; },
} as any);

const app = createApp({ generate: async () => ({ draft: { reply: "x", sensitive: false, sensitive_reason: "" }, inputTokens: 1, outputTokens: 1 }) });
let clientId = "", userId = "", token = "", accountId = "";
const noSleep = async () => {};

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = (await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id")).rows[0].id;
  clientId = (await query("INSERT INTO clients(organization_id, business_name) VALUES ($1,'Real Clinic') RETURNING id", [org])).rows[0].id;
  userId = (await query("INSERT INTO users(organization_id,email,password_hash,full_name,role,client_id) VALUES ($1,'c@x.in',$2,'C','client',$3) RETURNING id",
    [org, await hashPassword("password-123"), clientId])).rows[0].id;
  token = signToken({ id: userId, role: "client", organizationId: org, clientId });
});
after(async () => { setProviderForTests(null); await pool.end(); });
beforeEach(() => { g.refreshCalls = 0; g.refreshFails = null; g.listFails = []; });

test("live connect returns Google's consent URL with a signed state", async () => {
  const r = await request(app).post("/google/connect").set({ Authorization: `Bearer ${token}` }).expect(200);
  assert.equal(r.body.mode, "live");
  assert.match(r.body.authUrl, /^https:\/\/accounts\.google\.com\//);
});

test("OAuth callback rejects a forged state", async () => {
  const bad = jwt.sign({ uid: userId, cid: clientId, purpose: "gbp_oauth" }, "wrong-secret");
  await request(app).get(`/google/oauth/callback?code=c&state=${bad}`).expect(400);
});

test("OAuth callback stores encrypted tokens and redirects to the app", async () => {
  const state = jwt.sign({ uid: userId, cid: clientId, purpose: "gbp_oauth" }, process.env.JWT_SECRET ?? "dev-only-secret");
  const r = await request(app).get(`/google/oauth/callback?code=c&state=${state}`).expect(302);
  assert.equal(r.headers.location, "drsearch://google-connected");
  const t = (await query("SELECT t.*, g.id gid FROM oauth_tokens t JOIN google_accounts g ON g.id=t.google_account_id")).rows[0];
  accountId = t.gid;
  assert.ok(t.refresh_token_enc && !t.refresh_token_enc.includes("rt-1"), "refresh token stored encrypted");
});

test("test app gets its own return link, also when the client cancels or Google fails", async () => {
  const h = { Authorization: `Bearer ${token}` };
  const connect = async (scheme?: string) => new URL((await request(app).post("/google/connect").set(h).send(scheme ? { scheme } : {}).expect(200)).body.authUrl).searchParams.get("state");
  const cb = async (q: string) => (await request(app).get(`/google/oauth/callback?${q}`).expect(302)).headers.location;
  const test = await connect("drsearchtest");
  assert.equal(await cb(`error=access_denied&state=${test}`), "drsearchtest://google-connected?error=access_denied");
  assert.equal(await cb(`code=c&state=${await connect("https://evil.example")}`), "drsearch://google-connected");
  g.exchangeFails = new GoogleApiError(403, "SERVICE_DISABLED");
  assert.equal(await cb(`code=c&state=${test}`), "drsearchtest://google-connected?error=google_error");
  g.exchangeFails = null;
  assert.equal(await cb(`code=c&state=${test}`), "drsearchtest://google-connected");
});

test("connecting a real account removes the client's sample data", async () => {
  const mock = (await query("INSERT INTO google_accounts(client_id, google_account_name, is_mock) VALUES ($1,'accounts/mock-100',true) RETURNING id", [clientId])).rows[0].id;
  await query("INSERT INTO business_locations(client_id, google_account_id, google_location_name, title, is_mock) VALUES ($1,$2,'locations/mock-201','[MOCK]',true)", [clientId, mock]);
  const r = await request(app).get("/google/available-locations").set({ Authorization: `Bearer ${token}` }).expect(200);
  assert.deepEqual(r.body.map((a: any) => a.isMock), [false], "sample accounts are ignored in live mode");
  const state = jwt.sign({ uid: userId, cid: clientId, purpose: "gbp_oauth" }, process.env.JWT_SECRET ?? "dev-only-secret");
  await request(app).get(`/google/oauth/callback?code=c&state=${state}`).expect(302);
  const n = (await query("SELECT (SELECT count(*) FROM google_accounts WHERE is_mock)::int a, (SELECT count(*) FROM business_locations WHERE is_mock)::int l")).rows[0];
  assert.deepEqual(n, { a: 0, l: 0 });
});

test("access token is reused until near expiry, then refreshed", async () => {
  assert.equal(await getAccessToken(accountId), "at-1");
  assert.equal(g.refreshCalls, 0);
  await query("UPDATE oauth_tokens SET expires_at=now() + interval '30 seconds'");
  assert.equal(await getAccessToken(accountId), "at-r1");
  assert.equal(g.refreshCalls, 1);
});

test("a 401 forces one refresh and retries once", async () => {
  g.listFails = [new GoogleApiError(401, "unauth")];
  const r = await request(app).get("/google/available-locations").set({ Authorization: `Bearer ${token}` }).expect(200);
  assert.equal(r.body[0].locations.length, 2);
  assert.equal(g.refreshCalls, 1);
});

test("temporary Google errors retry with backoff, then succeed", async () => {
  const fails = [new GoogleApiError(503, "busy"), new GoogleApiError(429, "quota")];
  let calls = 0;
  const out = await withGoogle(accountId, async () => { calls++; const f = fails.shift(); if (f) throw f; return "ok"; }, noSleep);
  assert.equal(out, "ok");
  assert.equal(calls, 3);
});

test("client can only select locations Google lists for them", async () => {
  const h = { Authorization: `Bearer ${token}` };
  await request(app).put("/google/locations").set(h).send({ selected: ["locations/999"] }).expect(400);
  const r = await request(app).put("/google/locations").set(h).send({ selected: ["locations/1"] }).expect(200);
  assert.equal(r.body.managed, 1);
  const rows = (await query("SELECT google_location_name, is_managed FROM business_locations ORDER BY 1")).rows;
  assert.deepEqual(rows, [{ google_location_name: "locations/1", is_managed: true }, { google_location_name: "locations/2", is_managed: false }]);
});

test("a reply written on Google is picked up at the next sync", async () => {
  const loc = (await query("SELECT id FROM business_locations WHERE google_location_name='locations/1'")).rows[0].id;
  const review = { name: "accounts/9/locations/1/reviews/r1", starRating: 5, createTime: new Date().toISOString() };
  const status = async () => (await query("SELECT reply_status FROM business_reviews WHERE google_review_name=$1", [review.name])).rows[0].reply_status;
  g.reviews = [review];
  await syncLocationReviews(loc);
  assert.equal(await status(), "pending");
  g.reviews = [{ ...review, replyComment: "Thank you" }];
  assert.equal((await syncLocationReviews(loc)).added, 0);
  assert.equal(await status(), "published");
});

test("regular check stores new reviews for due locations, and never drafts or sends a reply", async () => {
  const loc = (await query("SELECT id FROM business_locations WHERE google_location_name='locations/1'")).rows[0].id;
  const age = (h: number) => query("UPDATE business_locations SET reviews_checked_at=now() - make_interval(hours => $1)", [h]);
  // Auto-reply fully on: the check must still not reply, to old reviews or new ones.
  await query(`INSERT INTO review_reply_settings(client_id, auto_reply, reply_positive, reply_neutral, reply_negative) VALUES ($1,true,true,true,true)
    ON CONFLICT (client_id) DO UPDATE SET auto_reply=true, reply_positive=true, reply_neutral=true, reply_negative=true`, [clientId]);
  const old = { name: "accounts/9/locations/1/reviews/old", starRating: 5, comment: "Old", createTime: "2025-01-01T00:00:00Z" };
  g.reviews = [old]; g.replies = 0;
  await age(4);
  assert.deepEqual(await syncDueReviews(), { checked: 1, added: 1, failed: 0 }, "locations/2 is not selected");
  assert.deepEqual(await syncDueReviews(), { checked: 0, added: 0, failed: 0 }, "not due again yet");
  g.reviews = [old, { ...old, name: "accounts/9/locations/1/reviews/new", createTime: new Date().toISOString() }];
  await age(2);
  assert.equal((await syncDueReviews()).checked, 0);
  await age(4);
  assert.deepEqual(await syncDueReviews(), { checked: 1, added: 1, failed: 0 });
  const st = (await query("SELECT DISTINCT reply_status s FROM business_reviews WHERE location_id=$1 AND google_review_name LIKE '%/old' OR google_review_name LIKE '%/new'", [loc])).rows;
  assert.deepEqual(st, [{ s: "pending" }]);
  assert.equal((await query("SELECT count(*)::int n FROM review_replies")).rows[0].n, 0);
  assert.equal(g.replies, 0, "nothing is sent to Google");
});

test("regular check skips unpaid clients, sample data and accounts to reconnect, and survives a Google failure", async () => {
  const due = async () => { await query("UPDATE business_locations SET reviews_checked_at=NULL"); return syncDueReviews(); };
  await query("UPDATE clients SET requires_payment=true");
  assert.equal((await due()).checked, 0, "plan not running");
  await query("UPDATE clients SET requires_payment=false");
  await query("UPDATE business_locations SET is_mock=true");
  assert.equal((await due()).checked, 0, "sample data");
  await query("UPDATE business_locations SET is_mock=false");
  await query("UPDATE google_accounts SET status='permission_revoked'");
  assert.equal((await due()).checked, 0, "must reconnect first");
  await query("UPDATE google_accounts SET status='connected'");
  g.reviewsFail = new GoogleApiError(400, "bad");
  assert.deepEqual(await due(), { checked: 1, added: 0, failed: 1 });
  g.reviewsFail = null;
  assert.equal((await syncDueReviews()).checked, 0, "a failing location waits for its next turn");
  assert.deepEqual(await due(), { checked: 1, added: 0, failed: 0 }, "and recovers");
  await query("UPDATE google_accounts SET status='connected'");
});

test("a switched-off Google API is a setup fault, not revoked access", async () => {
  g.listFails = [new GoogleApiError(403, '{"error":{"details":[{"reason":"SERVICE_DISABLED"}]}}')];
  const r = await request(app).get("/google/available-locations").set({ Authorization: `Bearer ${token}` }).expect(502);
  assert.match(r.body.error, /not switched on/);
  assert.equal((await query("SELECT status FROM google_accounts WHERE id=$1", [accountId])).rows[0].status, "api_error");
  await query("UPDATE google_accounts SET status='connected'");
});

test("live provider reads every page and names predefined services", async () => {
  const { GoogleProvider } = await import("../src/google/googleProvider.js");
  const real = globalThis.fetch, urls: string[] = [];
  globalThis.fetch = (async (u: string) => {
    urls.push(String(u));
    const body = String(u).includes("serviceItems")
      ? { categories: { primaryCategory: { name: "categories/d", displayName: "Dentist", serviceTypes: [{ serviceTypeId: "job_type_id:x", displayName: "Root canal" }] } },
          serviceItems: [{ structuredServiceItem: { serviceTypeId: "job_type_id:x" } }, { structuredServiceItem: { serviceTypeId: "job_type_id:y" } }] }
      : String(u).includes("pageToken=p%2F2") ? { reviews: [{ name: "b", starRating: "TWO" }] } : { reviews: [{ name: "a", starRating: "FIVE" }], nextPageToken: "p/2" };
    return new Response(JSON.stringify(body));
  }) as any;
  try {
    const p = new GoogleProvider();
    assert.deepEqual((await p.listReviews("t", "accounts/9", "locations/1")).map((r) => [r.name, r.starRating]), [["a", 5], ["b", 2]]);
    assert.equal(urls.length, 2);
    assert.deepEqual((await p.getServices("t", "locations/1")).services.map((s) => s.displayName), ["Root canal", "job_type_id:y"]);
  } finally { globalThis.fetch = real; }
});

test("403 marks permission revoked and stops calling Google", async () => {
  g.listFails = [new GoogleApiError(403, "PERMISSION_DENIED")];
  const r = await request(app).get("/google/available-locations").set({ Authorization: `Bearer ${token}` }).expect(409);
  assert.match(r.body.error, /reconnect/);
  const st = (await query("SELECT status FROM google_accounts WHERE id=$1", [accountId])).rows[0].status;
  assert.equal(st, "permission_revoked");
  const calls = g.refreshCalls;
  await assert.rejects(getAccessToken(accountId), /reconnect/);
  assert.equal(g.refreshCalls, calls, "no refresh attempted after revocation");
});

test("expired refresh token marks the account and is not retried", async () => {
  await query("UPDATE google_accounts SET status='connected'");
  await query("UPDATE oauth_tokens SET expires_at=now()");
  g.refreshFails = new GoogleApiError(400, '{"error":"invalid_grant"}');
  await assert.rejects(getAccessToken(accountId), /expired/);
  const st = (await query("SELECT status FROM google_accounts WHERE id=$1", [accountId])).rows[0].status;
  assert.equal(st, "authorization_expired");
  await assert.rejects(getAccessToken(accountId), /reconnect/);
  assert.equal(g.refreshCalls, 1, "second call does not hit Google again");
});

test("client sees account status in their connection list", async () => {
  const r = await request(app).get(`/clients/${clientId}/google/accounts`).set({ Authorization: `Bearer ${token}` }).expect(200);
  assert.equal(r.body[0].status, "authorization_expired");
});

test("disconnect revokes the grant at Google and deletes Google data", async () => {
  await request(app).post("/google/disconnect").set({ Authorization: `Bearer ${token}` }).expect(200);
  assert.deepEqual(g.revoked, ["rt-1"]);
  const n = (await query("SELECT (SELECT count(*) FROM google_accounts)::int a, (SELECT count(*) FROM oauth_tokens)::int t, (SELECT count(*) FROM business_locations)::int l")).rows[0];
  assert.deepEqual(n, { a: 0, t: 0, l: 0 });
});
