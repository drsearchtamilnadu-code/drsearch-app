import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "mock";
process.env.PUBLIC_URL = "https://test.example.in/";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { hashPassword } = await import("../src/auth/auth.js");
const { createApp } = await import("../src/app.js");
const { checkHelp, cleanTopics, plainDraft, DEFAULT_TOPICS } = await import("../src/ai/reviewHelp.js");
const { DAILY_DRAFTS, isGoogleReviewUrl, slugBase, wrapWords } = await import("../src/services/reviewPages.js");
const { setProviderForTests } = await import("../src/google/index.js");
const { MockProvider } = await import("../src/google/mockProvider.js");

let drafts: (string | Error)[] = [];
let seen: any[] = [];
let openingsSeen: string[] = [];
let topics: string[] | Error = ["Waiting time", "Friendly staff", "waiting time", "Pain relief", "Cleanliness"];
const help = {
  async write(a: any, opening: string) { seen.push(a); openingsSeen.push(opening); const d = drafts.shift() ?? "The waiting time could be better."; if (d instanceof Error) throw d; return { text: d, inputTokens: 10, outputTokens: 5 }; },
  async suggestTopics() { if (topics instanceof Error) throw topics; return { topics, inputTokens: 10, outputTokens: 5 }; },
};
const make = () => createApp({ async generate() { throw new Error("unused"); } } as any, {} as any, { reviewHelp: help });
let app = make();
const PW = "password-123";
const tok: Record<string, string> = {}, ids: Record<string, string> = {};
const as = (who: string) => ({ Authorization: `Bearer ${tok[who]}` });
const login = async (email: string) => (await request(app).post("/auth/login").send({ email, password: PW }).expect(200)).body.token as string;
const connect = async (who: string) => {
  await request(app).post("/google/connect").set(as(who)).expect(200);
  const a = await request(app).get("/google/available-locations").set(as(who)).expect(200);
  await request(app).put("/google/locations").set(as(who)).send({ selected: a.body[0].locations.map((l: any) => l.name) }).expect(200);
  return (await request(app).get(`/clients/${ids[who]}/locations`).set(as(who)).expect(200)).body.find((l: any) => l.google_location_name.endsWith("201")).id as string;
};
const answers = { rating: 2, service: "Teeth cleaning", good: ["Cleanliness"], better: ["Waiting time"], words: "", confirmed: true };
const count = async (kind: string) => (await query("SELECT count(*)::int n FROM review_page_events WHERE kind=$1", [kind])).rows[0].n;

before(async () => {
  setProviderForTests(new MockProvider());
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'admin@test.in',$2,'Admin','super_admin')", [org.rows[0].id, await hashPassword(PW)]);
  tok.admin = await login("admin@test.in");
  for (const n of ["a", "b"]) {
    ids[n] = (await request(app).post("/admin/clients").set(as("admin")).send({ businessName: `Clinic ${n}`, businessCategory: "Dentist", city: "Madurai", contactName: `Owner ${n}`, email: `${n}@client.in`, password: PW }).expect(201)).body.id;
    tok[n] = await login(`${n}@client.in`);
  }
  ids.loc = await connect("a");
});
beforeEach(() => { app = make(); seen = []; openingsSeen = []; drafts = []; }); // fresh rate limits
after(async () => { setProviderForTests(null); await pool.end(); });

const SLUG = "smile-dental-clinic-madurai";
const page = (body?: any, who = "a") => body
  ? request(app).put(`/locations/${ids.loc}/review-page`).set(as(who)).send(body)
  : request(app).get(`/locations/${ids.loc}/review-page`).set(as(who));

test("the page is made from the Google profile, with only neutral experiences", async () => {
  const r = await page().expect(200);
  assert.equal(r.body.url, `https://test.example.in/r/${SLUG}`);
  assert.equal(r.body.title, "Smile Dental Clinic - Madurai");
  assert.deepEqual(r.body.services, ["Teeth cleaning", "Root canal treatment"]);
  assert.deepEqual(r.body.topics, ["Waiting time", "Pain relief", "Cleanliness"]);
  assert.deepEqual(r.body.areas, ["Anna Nagar"]);
  assert.equal(r.body.googleReviewUrl, null);
  assert.equal((await page().expect(200)).body.id, r.body.id);
});

test("only the business and its staff can open or change it", async () => {
  await request(app).get(`/locations/${ids.loc}/review-page`).expect(401);
  await page(undefined, "b").expect(404);
  await page({ googleReviewUrl: "", services: [], topics: [], areas: [] }, "b").expect(404);
  await page(undefined, "admin").expect(200);
});

test("a second business with the same name gets its own link", async () => {
  const loc = await connect("b");
  const r = await request(app).get(`/locations/${loc}/review-page`).set(as("b")).expect(200);
  assert.match(r.body.url, new RegExp(`/r/${SLUG}-[0-9a-f]{4}$`));
});

test("lists can be edited; opinions, duplicates and non-Google links are refused", async () => {
  const good = { googleReviewUrl: "https://g.page/r/abc/review", services: ["Teeth cleaning", "Braces"], topics: ["Waiting time", "Cleanliness"], areas: ["Anna Nagar", "KK Nagar"] };
  assert.match((await page({ ...good, topics: ["Best doctor"] }).expect(400)).body.error, /neutral/);
  assert.match((await page({ ...good, services: ["Braces", "braces"] }).expect(400)).body.error, /once/);
  await page({ ...good, googleReviewUrl: "https://evil.example/review" }).expect(400);
  const r = await page(good).expect(200);
  assert.deepEqual(r.body.services, good.services);
  assert.equal(r.body.googleReviewUrl, good.googleReviewUrl);
});

test("the customer page opens without sign-in and counts visits", async () => {
  const html = await request(app).get(`/r/${SLUG}`).expect(200);
  assert.match(html.text, /review\.js/);
  await request(app).get("/r/assets/review.js").expect(200);
  const before = await count("open");
  const d = await request(app).get(`/r/${SLUG}/data`).expect(200);
  assert.equal(d.body.googleReviewUrl, "https://g.page/r/abc/review");
  assert.equal(d.body.aiHelp, true);
  assert.equal(d.body.client_id, undefined);
  assert.equal(await count("open"), before + 1);
  await request(app).post(`/r/${SLUG}/opened-google`).expect(200);
  assert.equal(await count("google"), 1);
  await request(app).get("/r/no-such-page").expect(404);
  await request(app).get("/r/no-such-page/data").expect(404);
});

test("the poster is a PNG that can be downloaded", async () => {
  const p = await request(app).get(`/r/${SLUG}/poster.png?download`).expect(200).expect("Content-Type", /png/);
  assert.match(p.headers["content-disposition"]!, /attachment.*review-poster\.png/);
  assert.equal(p.body.subarray(1, 4).toString(), "PNG");
});

test("the AI gets only what the customer gave, including a low rating", async () => {
  drafts = ["The clinic was clean but the waiting time could be better."];
  const r = await request(app).post(`/r/${SLUG}/help`).send({ ...answers, good: ["Cleanliness", "Made up topic"], service: "Not a service" }).expect(200);
  assert.deepEqual(r.body, { text: "The clinic was clean but the waiting time could be better.", ai: true });
  assert.deepEqual(seen[0], { rating: 2, service: undefined, area: undefined, good: ["Cleanliness"], better: ["Waiting time"], words: "", language: "en", length: "medium" });
});

test("a draft with invented details is never shown", async () => {
  drafts = ["Went last Tuesday, very clean.", "My neighbour told me about them. Clean place.", "Great experience, clean place."];
  const r = await request(app).post(`/r/${SLUG}/help`).send(answers).expect(200);
  assert.equal(seen.length, 3);
  assert.deepEqual(r.body, { text: "I came for Teeth cleaning. Cleanliness was good. Waiting time could be better.", ai: false });
});

test("if the AI is down the customer still gets their own answers", async () => {
  drafts = [new Error("down")];
  const r = await request(app).post(`/r/${SLUG}/help`).send({ ...answers, words: "Doctor explained well" }).expect(200);
  assert.equal(r.body.ai, false);
  assert.match(r.body.text, /Doctor explained well\./);
});

test("writing help needs a rating and at least one real answer", async () => {
  await request(app).post(`/r/${SLUG}/help`).send({ ...answers, rating: undefined }).expect(400);
  await request(app).post(`/r/${SLUG}/help`).send({ rating: 5, confirmed: true }).expect(400);
  assert.equal(seen.length, 0);
});

test("one visitor and one page can only use so much AI", async () => {
  for (let i = 0; i < 10; i++) await request(app).post(`/r/${SLUG}/help`).send(answers).expect(200);
  await request(app).post(`/r/${SLUG}/help`).send(answers).expect(429);
  app = make(); seen = [];
  await query("INSERT INTO review_page_events(page_id, kind) SELECT p.id, 'draft' FROM review_pages p, generate_series(1,$2) WHERE slug=$1", [SLUG, DAILY_DRAFTS]);
  assert.equal((await request(app).post(`/r/${SLUG}/help`).send(answers).expect(200)).body.ai, false);
  assert.equal(seen.length, 0);
  await query("DELETE FROM review_page_events WHERE kind='draft'");
});

test("without a running plan the page still leads to Google, but AI help stops", async () => {
  await query("UPDATE clients SET requires_payment=true WHERE id=$1", [ids.a]);
  const d = await request(app).get(`/r/${SLUG}/data`).expect(200);
  assert.equal(d.body.aiHelp, false);
  assert.ok(d.body.googleReviewUrl);
  await request(app).post(`/r/${SLUG}/help`).send(answers).expect(409);
  await query("UPDATE clients SET requires_payment=false WHERE id=$1", [ids.a]);
});

test("a printed QR code keeps working after Google is disconnected and connected again", async () => {
  await request(app).post("/google/disconnect").set(as("a")).expect(200);
  await request(app).get(`/r/${SLUG}/data`).expect(200);
  ids.loc = await connect("a");
  const r = await page().expect(200);
  assert.equal(r.body.url, `https://test.example.in/r/${SLUG}`);
  assert.deepEqual(r.body.areas, ["Anna Nagar", "KK Nagar"]);
});

test("Google's own review link is filled in when Google provides it", async () => {
  await query("UPDATE review_pages SET google_review_url=NULL WHERE slug=$1", [SLUG]);
  const p = new MockProvider(); p.getReviewUrl = async () => "https://search.google.com/local/writereview?placeid=abc";
  setProviderForTests(p);
  assert.equal((await page().expect(200)).body.googleReviewUrl, "https://search.google.com/local/writereview?placeid=abc");
  setProviderForTests(new MockProvider());
});

test("new experience ideas skip ones already listed, and fall back if the AI fails", async () => {
  const r = await request(app).post(`/locations/${ids.loc}/review-page/suggest-topics`).set(as("a")).expect(200);
  assert.deepEqual(r.body.topics, ["Pain relief"]);
  topics = new Error("down");
  const f = await request(app).post(`/locations/${ids.loc}/review-page/suggest-topics`).set(as("a")).expect(200);
  assert.ok(f.body.topics.includes("Price"));
});

test("helpers", () => {
  const a = { rating: 4, good: ["Price"], better: [], words: "came last week with my friend", language: "en" as const };
  assert.equal(checkHelp("I came last week with my friend. The price was good.", a), null);
  assert.match(checkHelp("Highly recommend!", a)!, /praise/);
  assert.match(checkHelp("They took 45 minutes.", a)!, /number/);
  assert.match(checkHelp("Call 9876543210", a)!, /contact/);
  assert.equal(plainDraft({ ...a, words: "", good: ["Price", "Staff behaviour", "Communication"] }), "Price, staff behaviour and communication were good.");
  assert.deepEqual(cleanTopics(DEFAULT_TOPICS), DEFAULT_TOPICS);
  assert.equal(slugBase("[MOCK] A&B  Café, Trichy"), "a-and-b-cafe-trichy");
  assert.match(slugBase("முருகன்"), /^review-[0-9a-f]{6}$/);
  for (const u of ["https://g.page/r/x/review", "https://maps.app.goo.gl/abc", "https://search.google.com/local/writereview?placeid=x", "https://www.google.com/maps/place/x"]) assert.ok(isGoogleReviewUrl(u), u);
  for (const u of ["http://g.page/r/x", "https://g.page.evil.in/r/x", "https://www.google.com/url?q=https://evil.in", "https://a@g.page/x", "javascript:alert(1)", ""]) assert.ok(!isGoogleReviewUrl(u), u);
  const len = (s: string) => s.length;
  assert.deepEqual(wrapWords("Sri Murugan Auto Works".split(" "), 12, 3, len), ["Sri Murugan", "Auto Works"]);
  assert.equal(wrapWords(["Coimbatore"], 5, 3, len), null);
});

test("the customer must confirm it is their own experience", async () => {
  const r = await request(app).post(`/r/${SLUG}/help`).send({ ...answers, confirmed: false }).expect(400);
  assert.match(JSON.stringify(r.body), /real experience/);
  assert.equal(seen.length, 0);
});

test("a near copy of an earlier draft is written again with another opening, and no text is stored", async () => {
  await query("DELETE FROM review_draft_prints");
  const one = "The clinic was clean but the waiting time could be better.", two = "Waited longer than I liked for my teeth cleaning, though everything there looked clean.";
  drafts = [one];
  await request(app).post(`/r/${SLUG}/help`).send(answers).expect(200);
  drafts = ["The clinic was very clean but the waiting time could be better.", two]; openingsSeen = [];
  assert.equal((await request(app).post(`/r/${SLUG}/help`).send(answers).expect(200)).body.text, two);
  assert.equal(new Set(openingsSeen).size, 2);
  drafts = [one, one, one]; // still alike after every try: the customer gets it anyway
  assert.deepEqual((await request(app).post(`/r/${SLUG}/help`).send(answers).expect(200)).body, { text: one, ai: true });
  const { rows } = await query("SELECT * FROM review_draft_prints");
  assert.equal(rows.length, 3);
  assert.doesNotMatch(JSON.stringify(rows), /clean|waiting/i);
});

test("the business chooses the language customers see first, and older apps don't reset it", async () => {
  const lists = { googleReviewUrl: "", services: ["Teeth cleaning"], topics: ["Waiting time", "Cleanliness"], areas: [] };
  assert.equal((await page({ ...lists, language: "ta" }).expect(200)).body.language, "ta");
  assert.equal((await page(lists).expect(200)).body.language, "ta");
  assert.equal((await request(app).get(`/r/${SLUG}/data`).expect(200)).body.language, "ta");
  await page({ ...lists, language: "fr" }).expect(400);
});

test("stock phrases and local time words are caught unless the customer wrote them", () => {
  const a = { rating: 4, good: ["Price"], better: [], words: "", language: "en", length: "medium" } as any;
  for (const t of ["Great experience, price was good.", "Price was good yaar.", "நேற்று போனேன், விலை நன்று.", "Pona vaaram ponen, price ok."]) assert.ok(checkHelp(t, a), t);
  assert.equal(checkHelp("Great experience, price was good.", { ...a, words: "great experience" }), null);
});
