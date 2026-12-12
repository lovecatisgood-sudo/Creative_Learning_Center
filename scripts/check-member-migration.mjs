import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { Client } from "pg";

// Run only in an empty local test database. All fixtures and DDL roll back.
const url = new URL(process.env.DATABASE_URL || "postgresql://invalid/invalid");
if (process.env.MEMBER_TEST_DATABASE !== "1" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    !/^\/[a-z0-9_]*_test$/.test(url.pathname) || url.search) {
  throw new Error("Refusing to run migration tests outside a disposable local test database");
}
const client = new Client({ connectionString: url.href });
const steps = readMigrationFiles({ migrationsFolder: "./drizzle" });
const migration = steps.find(step => step.folderMillis === 1786449600000);
assert.ok(migration, "Missing member migration");
const bootstrap = readFileSync("drizzle/member-schema-bootstrap.sql", "utf8");
const run = async step => {
  for (const statement of step.sql) await client.query(statement);
};
const snapshot = async () => (await client.query(`
  SELECT (SELECT jsonb_agg(m ORDER BY m.id) FROM member_accounts m) AS members,
         (SELECT jsonb_agg(p ORDER BY p.id) FROM parents p) AS parents,
         (SELECT jsonb_agg(c ORDER BY c.id) FROM children c) AS children,
         (SELECT last_value FROM member_accounts_id_seq) AS sequence
`)).rows[0];

await client.connect();
try {
  await client.query("BEGIN");
  await client.query("SET LOCAL lock_timeout = '3s'");
  const { rows } = await client.query("SELECT 1 FROM pg_tables WHERE schemaname IN ('public','drizzle') LIMIT 1");
  assert.equal(rows.length, 0, "Use an empty test database");
  for (const step of steps) {
    if (step === migration) break;
    await run(step);
  }
  await client.query("INSERT INTO parents (name, phone) VALUES ('Test', '0000000000')");
  await client.query("INSERT INTO children (parent_id, name) SELECT id, 'Test' FROM parents");
  await client.query("SAVEPOINT before_members");
  await run(migration);
  assert.equal((await snapshot()).members.length, 1, "Fresh account was missing");
  await client.query("ROLLBACK TO before_members");

  // Production had bootstrapped members while the journal still ended at 0006.
  await client.query(bootstrap);
  await client.query("UPDATE member_accounts SET public_uid = 'EXISTING', preferred_language = 'en', session_version = 7");
  const before = await snapshot();
  await run(migration);
  await run(migration);
  await client.query(bootstrap);
  assert.deepEqual(await snapshot(), before, "Replay changed an account or consumed a sequence number");

  await client.query("INSERT INTO parents (name, phone) VALUES ('Another test', '0000000001')");
  await run(migration);
  const after = await snapshot();
  assert.equal(after.members.length, 2);
  assert.deepEqual(after.members[0], before.members[0]);
  await run(migration);
  assert.deepEqual(await snapshot(), after);

  for (const attempt of [() => run(migration), () => client.query(bootstrap)]) {
    await client.query("SAVEPOINT incompatible");
    await client.query("ALTER TYPE public.member_consent_type ADD VALUE 'unexpected'");
    await assert.rejects(attempt, error => error.code === "42804" && /member_consent_type/.test(error.message));
    await client.query("ROLLBACK TO incompatible");
  }
  assert.deepEqual(await snapshot(), after);
  console.log("Member migration verified on fresh, bootstrapped, partially populated and incompatible schemas.");
} finally {
  try {
    await client.query("ROLLBACK");
  } finally {
    await client.end();
  }
}
