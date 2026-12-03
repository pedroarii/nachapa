const fs = require("node:fs");
const dotenv = require("dotenv");
dotenv.config({ path: ".env.development", quiet: true });

// Segredos locais (ex.: chave do Asaas sandbox). O Next expande "$VAR" nos .env,
// então um "$" literal fica escrito como "\$" e é desfeito aqui.
const LOCAL_ENV = ".env.development.local";
if (fs.existsSync(LOCAL_ENV)) {
  const local = dotenv.parse(fs.readFileSync(LOCAL_ENV));
  for (const [name, value] of Object.entries(local)) {
    process.env[name] ??= value.replaceAll("\\$", "$");
  }
}

const nextJest = require("next/jest");

const createJestConfig = nextJest({
  dir: ".",
});

const jestConfig = createJestConfig({
  moduleDirectories: ["node_modules", "<rootDir>"],
  // Os testes de ponta a ponta rodam no Playwright (npm run test:e2e).
  testPathIgnorePatterns: ["<rootDir>/tests/e2e/"],
  testTimeout: 60000,
});

module.exports = jestConfig;
