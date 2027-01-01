import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "mock";
process.env.TEST_LOGINS = "true";
process.env.RAZORPAY_KEY_ID = "rzp_test_abc";
process.env.RAZORPAY_KEY_SECRET = "key-secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "hook-secret";

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { config } = await import("../src/config.js");
const { createApp } = await import("../src/app.js");
const app = createApp();
const plans: any[] = [];
const subs: Record<string, any> = {};
const realFetch = globalThis.fetch;

globalThis.fetch = (async (url: string, init: any) => {
  const [, kind, id, action] = new URL(url).pathname.replace("/v1", "").split("/");
  const body = init.body ? JSON.parse(init.body) : undefined;
  let out: any;
  if (kind === "plans") { plans.push(body); out = { id: `plan_${plans.length}` }; }
  else if (!id) { out = { id: `sub_${Object.keys(subs).length + 1}`, status: "created", current_end: null }; subs[out.id] = out; }
  else { out = subs[id]; if (action === "cancel") out.status = "cancelled"; }
  return new Response(JSON.stringify(out), { headers: { "Content-Type": "application/json" } });
}) as any;

let auth: Record<string, string>;
before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const r = await request(app).post("/auth/test-login").send({ role: "client" }).expect(200);
  auth = { Authorization: `Bearer ${r.body.token}` };
});
after(() => { globalThis.fetch = realFetch; return pool.end(); });

const price = async () => (await request(app).get("/pricing").expect(200)).body.monthlyPriceInr;
const subscribe = async () => (await request(app).post("/pay/subscribe").set(auth).send({ plan: "starter", cycle: "monthly" }).expect(200)).body.subscriptionId;

test("normal price unless it is the test version; live Razorpay keys always get the normal price", async () => {
  config.testLogins = false;
  assert.equal(await price(), 999);
  config.testLogins = true;
  assert.equal(await price(), 5);
  config.razorpay.keyId = "rzp_live_abc";
  assert.equal(await price(), 999);
  config.razorpay.keyId = "rzp_test_abc";
});

test("the test version shows and charges 5 rupees, and replaces a checkout opened at the old price", async () => {
  config.testPlanPriceInr = 999;
  const old = await subscribe();
  config.testPlanPriceInr = 5;
  assert.equal((await request(app).get("/plans").set(auth).expect(200)).body[0].monthly_price_inr, 5);
  assert.equal((await request(app).get("/billing/options").set(auth).expect(200)).body.priceInr, 5);
  const now = await subscribe();
  assert.notEqual(now, old);
  assert.equal(subs[old].status, "cancelled");
  assert.deepEqual(plans.map((p) => p.item.amount), [99900, 500]);
  assert.equal((await query("SELECT monthly_price_inr FROM subscription_plans")).rows[0].monthly_price_inr, 999);
});
