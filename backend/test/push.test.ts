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
const { checkReceipts } = await import("../src/services/push.js");

const tok = (n: string) => `ExponentPushToken[phone-${n.padEnd(12, "0")}]`;
let batches: any[][] = [];
let answer = (m: any): any => ({ status: "ok", id: `r-${m.to}` });
let receipts: Record<string, any> = {};
const push = {
  async send(m: any[]) { batches.push(m); return m.map((x) => answer(x)); },
  async receipts(ids: string[]) { return Object.fromEntries(ids.filter((i) => receipts[i]).map((i) => [i, receipts[i]])); },
};
const app = createApp(undefined, undefined, { push });
const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
const login = async (email: string) => (await request(app).post("/auth/login").send({ email, password: "password-123" }).expect(200)).body.token;
let admin = "", a = "", b = "", clientA = "", clientB = "", seq = 0;
const send = (body: any, token = admin) => request(app).post("/admin/notifications").set(bearer(token))
  .send({ requestId: `request-${++seq}`, clientId: null, title: "Diwali offer", body: "20% off this week", ...body });

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'admin@test.in',$2,'Admin','super_admin')", [org.rows[0].id, await hashPassword("password-123")]);
  admin = await login("admin@test.in");
  const add = async (email: string) => (await request(app).post("/admin/clients").set(bearer(admin))
    .send({ businessName: `Shop ${email}`, contactName: "Owner", email, password: "password-123" }).expect(201)).body.id;
  clientA = await add("a@c.in"); clientB = await add("b@c.in");
  a = await login("a@c.in"); b = await login("b@c.in");
});
after(() => pool.end());

test("phones register only when signed in, and with a real Expo token", async () => {
  await request(app).post("/push/register").send({ token: tok("a") }).expect(401);
  await request(app).post("/push/register").set(bearer(a)).send({ token: "nonsense" }).expect(400);
  await request(app).post("/push/register").set(bearer(a)).send({ token: tok("a") }).expect(200);
  await request(app).post("/push/register").set(bearer(a)).send({ token: tok("a") }).expect(200);
  await request(app).post("/push/register").set(bearer(b)).send({ token: tok("b") }).expect(200);
  const g = await request(app).get("/admin/notifications").set(bearer(admin)).expect(200);
  assert.deepEqual(g.body.phonesByClient, { [clientA]: 1, [clientB]: 1 });
});

test("only the admin can send", async () => {
  await send({}, a).expect(403);
  await request(app).get("/admin/notifications").set(bearer(a)).expect(403);
  await send({ title: " " }).expect(400);
  await send({ clientId: "00000000-0000-0000-0000-000000000000" }).expect(404);
  assert.equal(batches.length, 0);
});

test("sends to everyone or to one client, and each client sees only their own messages", async () => {
  const all = await send({}).expect(201);
  assert.equal(all.body.sent, 2);
  assert.deepEqual(batches[0].map((m) => m.to).sort(), [tok("a"), tok("b")]);
  assert.equal(batches[0][0].channelId, "updates");
  batches = [];
  await send({ clientId: clientA, title: "For A" }).expect(201);
  assert.deepEqual(batches.flat().map((m) => m.to), [tok("a")]);
  const seen = async (t: string) => (await request(app).get("/notifications").set(bearer(t)).expect(200)).body.map((n: any) => n.title);
  assert.deepEqual(await seen(a), ["For A", "Diwali offer"]);
  assert.deepEqual(await seen(b), ["Diwali offer"]);
});

test("a repeated Send does not notify people twice", async () => {
  batches = [];
  const one = await send({ requestId: "same-request" }).expect(201);
  const two = await send({ requestId: "same-request" }).expect(200);
  assert.equal(one.body.id, two.body.id);
  assert.equal(batches.length, 1);
  await query("UPDATE notifications SET finished_at=NULL WHERE request_id='same-request'"); // still going out
  await send({ requestId: "same-request" }).expect(409);
  assert.equal(batches.length, 1);
});

test("suspended clients get nothing; more than 100 phones go in batches", async () => {
  await request(app).patch(`/admin/clients/${clientB}`).set(bearer(admin)).send({ status: "suspended" }).expect(200);
  await query("INSERT INTO push_devices(token,user_id) SELECT 'ExponentPushToken[bulk-phone-'||g||']', (SELECT id FROM users WHERE email='a@c.in') FROM generate_series(1,204) g");
  batches = [];
  const r = await send({}).expect(201);
  assert.equal(r.body.devices, 205);
  assert.deepEqual(batches.map((x) => x.length), [100, 100, 5]);
  assert.ok(!batches.flat().some((m) => m.to === tok("b")));
  await query("DELETE FROM push_devices WHERE token LIKE '%bulk%'");
  await request(app).patch(`/admin/clients/${clientB}`).set(bearer(admin)).send({ status: "active" }).expect(200);
});

test("failures are counted with the reason, and phones without the app are forgotten", async () => {
  answer = (m) => m.to === tok("b") ? { status: "error", message: "gone", details: { error: "DeviceNotRegistered" } } : { status: "ok", id: "late" };
  const r = await send({}).expect(201);
  assert.deepEqual([r.body.sent, r.body.failed, r.body.error], [1, 1, "DeviceNotRegistered"]);
  assert.equal((await query("SELECT 1 FROM push_devices WHERE token=$1", [tok("b")])).rowCount, 0);

  receipts = { late: { status: "error", message: "bad key", details: { error: "InvalidCredentials" } } };
  await checkReceipts(push); // too early: nothing is read yet
  const row = async () => (await query("SELECT sent, failed FROM notifications WHERE id=$1", [r.body.id])).rows[0];
  assert.deepEqual(await row(), { sent: 1, failed: 1 });
  await query("UPDATE push_receipts SET created_at = now() - interval '20 minutes'");
  await checkReceipts(push);
  assert.deepEqual(await row(), { sent: 0, failed: 2 });
  assert.equal((await query("SELECT 1 FROM push_devices WHERE token=$1", [tok("a")])).rowCount, 1); // a server-side fault keeps the phone
  answer = () => { throw new Error("Expo is down"); };
  const down = await send({}).expect(201);
  assert.deepEqual([down.body.failed, down.body.error], [1, "Expo is down"]);
});

test("a client who signed up but has not paid can register and receive", async () => {
  await query("UPDATE clients SET requires_payment=true WHERE id=$1", [clientA]);
  assert.equal((await request(app).get("/auth/me").set(bearer(a)).expect(200)).body.needsPlan, true);
  await request(app).post("/push/register").set(bearer(a)).send({ token: tok("a") }).expect(200);
  answer = (m) => ({ status: "ok", id: `x-${m.to}` });
  assert.equal((await send({ clientId: clientA }).expect(201)).body.sent, 1);
});

test("a phone follows whoever signed in last, and is forgotten on sign-out", async () => {
  await request(app).post("/push/register").set(bearer(b)).send({ token: tok("a") }).expect(200);
  const g = await request(app).get("/admin/notifications").set(bearer(admin)).expect(200);
  assert.deepEqual(g.body.phonesByClient, { [clientB]: 1 });
  await request(app).post("/push/unregister").send({ token: tok("a") }).expect(200);
  assert.equal((await query("SELECT 1 FROM push_devices")).rowCount, 0);
});
