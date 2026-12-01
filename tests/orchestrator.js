import { execFile } from "node:child_process";
import { promisify } from "node:util";
import retry from "async-retry";
import database from "infra/database.js";

const execFileAsync = promisify(execFile);

async function waitForAllServices() {
  await waitForWebServer();

  async function waitForWebServer() {
    return retry(fetchStatusPage, {
      retries: 100,
      maxTimeout: 1000,
    });

    async function fetchStatusPage() {
      const response = await fetch("http://localhost:3000/api/v1/status");

      if (response.status !== 200) {
        throw new Error(`Status page returned ${response.status}`);
      }
    }
  }
}

async function clearDatabase() {
  await database.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
}

// O node-pg-migrate só existe como ESM, que o Jest não carrega; por isso as
// migrations rodam pelo mesmo script usado no deploy, em outro processo.
async function runPendingMigrations(dir) {
  const args = [
    "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
    "infra/scripts/migrate.js",
  ];

  if (dir) {
    args.push(dir);
  }

  return execFileAsync("node", args, { env: process.env });
}

const orchestrator = {
  waitForAllServices,
  clearDatabase,
  runPendingMigrations,
};

export default orchestrator;
