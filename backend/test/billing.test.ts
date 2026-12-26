import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import request from "supertest";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
process.env.GBP_MODE = "mock";
process.env.TOKEN_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
process.env.RAZORPAY_KEY_ID = "rzp_test_abc";
process.env.RAZORPAY_KEY_SECRET = "key-secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "hook-secret";

const { pool, query } = await import("../src/db.js");
const { migrate } = await import("../src/migrate.js");
const { config } = await import("../src/config.js");
const { hashPassword } = await import("../src/auth/auth.js");
const { createApp } = await import("../src/app.js");
const { reconcileSubscriptions } = await import("../src/services/billing.js");

// ---- A small in-memory Razorpay ----
const subs: Record<string, any> = {};
const payments: Record<string, any> = {};
const calls: { method: string; path: string; body: any; auth: string }[] = [];
let down = false;
const realFetch = globalThis.fetch;
const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = (async (url: string, init: any) => {
  if (down) throw new Error("network down");
  const path = String(url).replace("https://api.razorpay.com/v1", "");
  const body = init.body ? JSON.parse(init.body) : undefined;
  calls.push({ method: init.method, path, body, auth: init.headers.Authorization });
  if (path === "/plans") return reply(200, { id: `plan_${calls.length}` });
  if (path === "/subscriptions") {
    const s = { id: `sub_${Object.keys(subs).length + 1}`, status: "created", current_end: null, plan_id: body.plan_id };
    subs[s.id] = s;
    return reply(200, s);
  }
  const [, kind, id, action] = path.split("/");
  if (kind === "payments") return payments[id!] ? reply(200, payments[id!]) : reply(400, { error: { description: "no payment" } });
  const s = subs[id!];
  if (!s) return reply(400, { error: { description: "no subscription" } });
  if (action === "cancel") {
    if (["cancelled", "expired", "completed"].includes(s.status)) return reply(400, { error: { description: "not cancellable" } });
    if (!body.cancel_at_cycle_end) s.status = "cancelled";
  }
  return reply(200, s);
}) as any;

const app = createApp();
const PW = "password-123";
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const as = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });
const login = async (email: string) => (await request(app).post("/auth/login").send({ email, password: PW }).expect(200)).body.token as string;
const hmac = (m: string, secret: string) => createHmac("sha256", secret).update(m).digest("hex");
const nextMonth = () => Math.floor(Date.now() / 1000) + 30 * 86400;
const webhook = (event: string, subId: string, payment?: any, secret = "hook-secret") => {
  const raw = JSON.stringify({ entity: "event", event, payload: { subscription: { entity: { id: subId, status: "ignored" } }, ...(payment ? { payment: { entity: payment } } : {}) } });
  return request(app).post("/webhooks/razorpay").set("Content-Type", "application/json").set("X-Razorpay-Signature", hmac(raw, secret)).send(raw);
};
const pay = (id: string, amount = 99900) => (payments[id] = { id, amount, currency: "INR", status: "captured", method: "upi", created_at: Math.floor(Date.now() / 1000) });
const subscribe = (who: string, plan = "starter", cycle = "monthly") => request(app).post("/pay/subscribe").set(as(who)).send({ plan, cycle });
const status = async (who: string) => (await request(app).get("/pay/status").set(as(who)).expect(200)).body;

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'admin@test.in',$2,'Admin','super_admin')", [org.rows[0].id, await hashPassword(PW)]);
  // A second plan with a yearly price, to cover switching plans and yearly billing.
  await query("INSERT INTO subscription_plans(code, name, monthly_price_inr, annual_price_inr, location_limit, features) VALUES ('growth', 'Growth', 2499, 24990, 3, '{}')");
  tok.admin = await login("admin@test.in");
  for (const n of ["a", "b", "c", "d"]) {
    const r = await request(app).post("/admin/clients").set(as("admin")).send({ businessName: `Shop ${n}`, contactName: `Owner ${n}`, email: `${n}@c.in`, password: PW }).expect(201);
    ids[n] = r.body.id; tok[n] = await login(`${n}@c.in`);
  }
});
after(() => { globalThis.fetch = realFetch; return pool.end(); });

test("the payment page loads, allows Razorpay, and is not linked from pages the app opens", async () => {
  const r = await request(app).get("/pay").expect(200);
  assert.match(r.headers["content-security-policy"]!, /script-src 'self' https:\/\/checkout\.razorpay\.com/);
  await request(app).get("/pay/pay.js").expect(200).expect("Content-Type", /javascript/);
  for (const p of ["/privacy", "/terms", "/delete-account"]) assert.doesNotMatch((await request(app).get(p)).text, /href="\/pay/);
});

test("the staff page loads, and only the admin can add clients", async () => {
  await request(app).get("/staff").expect(200).expect("Content-Type", /html/);
  await request(app).get("/staff/staff.js").expect(200).expect("Content-Type", /javascript/);
  const body = { businessName: "Shop x", contactName: "Owner x", email: "x@c.in", password: PW };
  await request(app).post("/admin/clients").send(body).expect(401);
  await request(app).post("/admin/clients").set(as("a")).send(body).expect(403);
});

test("only signed-in clients can subscribe", async () => {
  await request(app).post("/pay/subscribe").send({ plan: "starter", cycle: "monthly" }).expect(401);
  await subscribe("admin").expect(403);
  await subscribe("a", "nope").expect(404);
  await subscribe("a", "starter", "annual").expect(404); // no yearly option
});

test("starting checkout charges the server's price and activates nothing", async () => {
  const r = await subscribe("a").expect(200);
  assert.equal(r.body.subscriptionId, "sub_1");
  assert.equal(r.body.keyId, "rzp_test_abc");
  assert.ok(!JSON.stringify(r.body).includes("key-secret"));
  const plan = calls.find((c) => c.path === "/plans")!;
  assert.deepEqual([plan.body.item.amount, plan.body.item.currency, plan.body.period], [99900, "INR", "monthly"]);
  assert.equal(calls.find((c) => c.path === "/subscriptions")!.body.total_count, 120);
  assert.equal((await status("a")).subscription, null);
});

test("reopening the same plan reuses the checkout; another plan replaces it", async () => {
  assert.equal((await subscribe("a").expect(200)).body.subscriptionId, "sub_1");
  assert.equal((await subscribe("a", "growth", "annual").expect(200)).body.subscriptionId, "sub_2");
  assert.equal(subs.sub_1.status, "cancelled");
  const plan = calls.filter((c) => c.path === "/plans").at(-1)!;
  assert.deepEqual([plan.body.item.amount, plan.body.period], [2499000, "yearly"]);
  assert.equal(calls.filter((c) => c.path === "/subscriptions").at(-1)!.body.total_count, 10);
});

test("a forged or someone else's payment result is refused", async () => {
  pay("pay_1", 2499000);
  const body = { razorpay_payment_id: "pay_1", razorpay_subscription_id: "sub_2", razorpay_signature: hmac("pay_1|sub_2", "wrong") };
  await request(app).post("/pay/verify").set(as("a")).send(body).expect(400);
  const good = { ...body, razorpay_signature: hmac("pay_1|sub_2", "key-secret") };
  await request(app).post("/pay/verify").set(as("b")).send(good).expect(404);
  // Correct signature, but Razorpay does not say active yet: still not active.
  subs.sub_2.status = "authenticated";
  assert.equal((await request(app).post("/pay/verify").set(as("a")).send(good).expect(200)).body.active, false);
  const s = await status("a");
  assert.equal(s.confirming, true);
  assert.equal(s.subscription, null);
  await subscribe("a").expect(409); // cannot pay twice while confirming
});

test("webhooks need a valid signature, activate the plan, and repeats are harmless", async () => {
  Object.assign(subs.sub_2, { status: "active", current_end: nextMonth() });
  await webhook("subscription.charged", "sub_2", payments.pay_1, "bad-secret").expect(400);
  await webhook("subscription.charged", "sub_2", payments.pay_1).expect(200);
  await webhook("subscription.charged", "sub_2", payments.pay_1).expect(200);
  await webhook("subscription.charged", "sub_unknown", pay("pay_x")).expect(200);
  const s = await status("a");
  assert.equal(s.subscription.status, "active");
  assert.equal(s.payments.length, 1);
  assert.equal(s.payments[0].amount_paise, 2499000);
  await subscribe("a").expect(409);
});

test("the app sees the paid plan, and other clients do not", async () => {
  const r = await request(app).get(`/clients/${ids.a}/subscription`).set(as("a")).expect(200);
  assert.equal(r.body.subscription.plan_name, "Growth");
  assert.equal(r.body.paymentsEnabled, true);
  assert.equal((await request(app).get(`/clients/${ids.a}/dashboard`).set(as("a")).expect(200)).body.subscription.status, "active");
  await request(app).get(`/clients/${ids.a}/subscription`).set(as("b")).expect(404);
});

test("an old event cannot undo newer state; failed renewals show as past due", async () => {
  await webhook("subscription.pending", "sub_2").expect(200); // late event, Razorpay already says active
  assert.equal((await status("a")).subscription.status, "active");
  subs.sub_2.status = "halted";
  await webhook("subscription.halted", "sub_2").expect(200);
  assert.equal((await status("a")).subscription.status, "past_due");
  subs.sub_2.status = "active";
  await webhook("subscription.activated", "sub_2").expect(200);
});

test("cancel keeps the paid period and stops at its end", async () => {
  await request(app).post("/pay/cancel").set(as("b")).send({}).expect(409);
  await request(app).post("/pay/cancel").set(as("a")).send({}).expect(200);
  assert.deepEqual(calls.at(-1)!.body, { cancel_at_cycle_end: true });
  assert.equal((await status("a")).subscription.cancel_at_period_end, true);
  subs.sub_2.status = "cancelled";
  await webhook("subscription.cancelled", "sub_2").expect(200);
  assert.equal((await status("a")).subscription.status, "cancelled");
  await subscribe("a").expect(200); // can choose again, and the old plan stays visible until it is paid
  assert.equal((await status("a")).subscription.plan_name, "Growth");
});

test("a missed webhook is picked up by the hourly check", async () => {
  const id = (await subscribe("b").expect(200)).body.subscriptionId;
  Object.assign(subs[id], { status: "active", current_end: nextMonth() });
  await reconcileSubscriptions();
  assert.equal((await request(app).get(`/clients/${ids.b}/subscription`).set(as("b"))).body.subscription.status, "active");
});

test("deleting an account stops autopay first, or does not delete", async () => {
  const id = (await query("SELECT razorpay_subscription_id AS id FROM subscriptions WHERE client_id=$1", [ids.b])).rows[0].id;
  down = true;
  await request(app).post("/account/delete").set(as("b")).send({ password: PW }).expect(502);
  down = false;
  await status("b");
  await request(app).post("/account/delete").set(as("b")).send({ password: PW }).expect(200);
  assert.equal(subs[id].status, "cancelled");
});

test("Razorpay being down gives a clear error and starts nothing", async () => {
  down = true;
  const r = await subscribe("c");
  down = false;
  assert.equal(r.status, 502);
  assert.equal((await query("SELECT 1 FROM subscriptions WHERE client_id=$1", [ids.c])).rowCount, 0);
});

test("two quick taps create one subscription", async () => {
  const before = Object.keys(subs).length;
  const r = await Promise.all([subscribe("d"), subscribe("d")]);
  assert.ok(r.every((x) => [200, 409].includes(x.status)) && r.some((x) => x.status === 200));
  assert.equal(Object.keys(subs).length, before + 1);
});

test("test-mode plans do not count once live keys are used; no payments without the webhook secret", async () => {
  const id = (await subscribe("c").expect(200)).body.subscriptionId;
  Object.assign(subs[id], { status: "active", current_end: nextMonth() });
  assert.equal((await status("c")).subscription.status, "active");
  config.razorpay.keyId = "rzp_live_abc";
  assert.equal((await status("c")).subscription, null);
  config.razorpay.keyId = "rzp_test_abc";
  config.razorpay.webhookSecret = "";
  await subscribe("d").expect(503);
  await webhook("subscription.charged", id).expect(503);
  config.razorpay.webhookSecret = "hook-secret";
});
