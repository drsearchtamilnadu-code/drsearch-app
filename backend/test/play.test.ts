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

const fakeAi = { async generate() { return { draft: { reply: "Thanks!", sensitive: false, sensitive_reason: "" }, inputTokens: 1, outputTokens: 1 }; } };
const app = createApp(fakeAi);
const PW = "password-123";
const tok: Record<string, string> = {};
const ids: Record<string, string> = {};
const login = async (email: string) => (await request(app).post("/auth/login").send({ email, password: PW }).expect(200)).body.token as string;
const as = (k: string) => ({ Authorization: `Bearer ${tok[k]}` });

before(async () => {
  await query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
  await migrate();
  const org = await query("INSERT INTO organizations(name) VALUES ('DR.SEARCH') RETURNING id");
  await query("INSERT INTO users(organization_id,email,password_hash,full_name,role) VALUES ($1,'admin@test.in',$2,'Admin','super_admin')", [org.rows[0].id, await hashPassword(PW)]);
  tok.admin = await login("admin@test.in");
  for (const n of ["a", "b"]) {
    const r = await request(app).post("/admin/clients").set(as("admin"))
      .send({ businessName: `Shop ${n}`, businessCategory: "Bakery", city: "Chennai", contactName: `Owner ${n}`, email: `${n}@c.in`, password: PW }).expect(201);
    ids[n] = r.body.id; tok[n] = await login(`${n}@c.in`);
  }
  await request(app).post("/admin/employees").set(as("admin")).send({ fullName: "Emp", email: "emp@t.in", password: PW }).expect(201);
  tok.emp = await login("emp@t.in");
});
after(() => pool.end());

test("public policy pages load without sign-in", async () => {
  for (const p of ["/privacy", "/terms", "/delete-account"]) {
    const r = await request(app).get(p).expect(200);
    assert.match(r.headers["content-type"], /html/);
    assert.match(r.text, /DR\.SEARCH/);
  }
});

test("web deletion request is stored, bad email is refused", async () => {
  await request(app).post("/delete-account").type("form").send({ email: "nope", scope: "account" }).expect(400);
  const r = await request(app).post("/delete-account").type("form").send({ email: "a@c.in", scope: "data", details: "posts" }).expect(200);
  assert.match(r.text, /Request received/);
  const { rows } = await query("SELECT scope FROM account_deletion_requests WHERE email='a@c.in'");
  assert.equal(rows[0].scope, "data");
});

test("AI content can be reported", async () => {
  await request(app).post("/ai-reports").set(as("a")).send({ kind: "post", content: "bad text", reason: "offensive" }).expect(201);
  await request(app).post("/ai-reports").send({ kind: "post", content: "x" }).expect(401);
});

test("account deletion: wrong password, owner refused, client workspace removed, others untouched", async () => {
  await request(app).post("/account/delete").set(as("a")).send({ password: "wrong" }).expect(401);
  await request(app).post("/account/delete").set(as("admin")).send({ password: PW }).expect(409);
  await request(app).post("/account/delete").set(as("a")).send({ password: PW }).expect(200);
  assert.equal((await query("SELECT 1 FROM clients WHERE id=$1", [ids.a])).rowCount, 0);
  assert.equal((await query("SELECT 1 FROM clients WHERE id=$1", [ids.b])).rowCount, 1);
  await request(app).post("/auth/login").send({ email: "a@c.in", password: PW }).expect(401);
  await request(app).get("/auth/me").set(as("a")).expect(401);
  await request(app).get("/auth/me").set(as("b")).expect(200);
  await request(app).post("/account/delete").set(as("emp")).send({ password: PW }).expect(200);
  await request(app).post("/auth/login").send({ email: "emp@t.in", password: PW }).expect(401);
});
