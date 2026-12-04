import { execFileSync } from "node:child_process";
import { expect, test } from "@playwright/test";
import pg from "pg";

const EMAIL = `chapa-e2e-${Date.now()}@teste.local`;
const PASSWORD = "senha-forte-da-chapa";

async function query(text, values) {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    return await client.query(text, values);
  } finally {
    await client.end();
  }
}

test.beforeAll(() => {
  execFileSync(
    "node",
    [
      "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
      "infra/scripts/create-user.js",
      "--store",
      "xgordo",
      "--email",
      EMAIL,
      "--name",
      "Chapeiro Teste",
    ],
    { env: process.env, input: `${PASSWORD}\n` },
  );
});

test.afterAll(async () => {
  await query("DELETE FROM users WHERE email = $1;", [EMAIL]);
});

async function signIn(page, password) {
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/painel\/entrar$/);
  await page.getByLabel("E-mail").fill(EMAIL);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("a equipe entra no painel da loja e sai", async ({ page }) => {
  await signIn(page, PASSWORD);

  await expect(page).toHaveURL(/\/painel$/);
  await expect(
    page.getByRole("heading", { name: "X Gordo Express" }),
  ).toBeVisible();
  await expect(page.getByText("Chapeiro Teste")).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();

  await expect(page).toHaveURL(/\/painel\/entrar$/);
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/painel\/entrar$/);
});

test("senha errada mostra o aviso e não entra", async ({ page }) => {
  await signIn(page, "senha-errada-123");

  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  await expect(page).toHaveURL(/\/painel\/entrar$/);
});
