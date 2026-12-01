import { resolve } from "node:path";
import { runner } from "node-pg-migrate";

const DEFAULT_MIGRATIONS_DIR = resolve("infra", "migrations");

async function runPendingMigrations({ dir = DEFAULT_MIGRATIONS_DIR } = {}) {
  // O Neon expõe a conexão sem pooler em DATABASE_URL_UNPOOLED; o lock que
  // o node-pg-migrate usa não funciona através do pooler.
  const databaseUrl =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL não está configurada.");
  }

  return runner({
    databaseUrl,
    dir: resolve(dir),
    direction: "up",
    migrationsTable: "pgmigrations",
    log: () => {},
  });
}

const migrator = {
  runPendingMigrations,
};

export default migrator;
