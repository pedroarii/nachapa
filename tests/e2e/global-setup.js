import { execFileSync } from "node:child_process";

// Roda depois que o next dev responde, ou seja, com o banco no ar.
export default function globalSetup() {
  execFileSync(
    "node",
    [
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      "infra/scripts/migrate.js",
    ],
    { env: process.env, stdio: "inherit" },
  );
}
