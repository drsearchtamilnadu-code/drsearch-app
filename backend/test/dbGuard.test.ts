import { test, after } from "node:test";
import assert from "node:assert/strict";

process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? "postgres://drsearch:drsearch@localhost:5432/drsearch_test";
const { pool } = await import("../src/db.js");
const { guardDatabase } = await import("../src/dbGuard.js");
after(() => pool.end());

test("a test server refuses a database the live server has marked", async () => {
  await pool.query("DROP TABLE IF EXISTS app_instance");
  await guardDatabase(true);                       // unmarked database: a test server may use it
  await guardDatabase(false);                      // the live server marks it
  await guardDatabase(false);                      // and can start again
  await assert.rejects(() => guardDatabase(true), /live database/);
  await pool.query("DROP TABLE app_instance");
});
