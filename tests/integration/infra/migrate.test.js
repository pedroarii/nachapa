import { execFile } from "node:child_process";
import { promisify } from "node:util";
import database from "infra/database.js";
import orchestrator from "tests/orchestrator.js";

const execFileAsync = promisify(execFile);
const FIXTURE_MIGRATIONS_DIR = "tests/fixtures/migrations";

function runMigrateScript(env = process.env) {
  return execFileAsync(
    "node",
    [
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      "infra/scripts/migrate.js",
      FIXTURE_MIGRATIONS_DIR,
    ],
    { env },
  );
}

async function tableExists(tableName) {
  const result = await database.query({
    text: "SELECT to_regclass($1) IS NOT NULL AS exists;",
    values: [tableName],
  });
  return result.rows[0].exists;
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await database.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
});

describe("infra/scripts/migrate.js", () => {
  test("applies pending migrations", async () => {
    const { stdout } = await runMigrateScript();

    expect(stdout).toContain(
      "Migration aplicada: 1764600000000_create-migration-test",
    );
    expect(await tableExists("migration_test")).toBe(true);
  });

  test("does not apply the same migration twice", async () => {
    await runMigrateScript();
    const { stdout } = await runMigrateScript();

    expect(stdout).toContain("Nenhuma migration pendente.");

    const result = await database.query(
      "SELECT count(*)::int AS count FROM pgmigrations;",
    );
    expect(result.rows[0].count).toBe(1);
  });

  test("exits with an error when DATABASE_URL is not set", async () => {
    const env = { ...process.env };
    delete env.DATABASE_URL;
    delete env.DATABASE_URL_UNPOOLED;

    await expect(runMigrateScript(env)).rejects.toMatchObject({
      code: 1,
      stderr: expect.stringContaining("DATABASE_URL"),
    });
  });
});
