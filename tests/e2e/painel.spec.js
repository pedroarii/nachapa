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

async function placePaidOrder(request) {
  const menu = await query(
    `SELECT p.id FROM products p JOIN stores s ON s.id = p.store_id
      WHERE s.slug = 'xgordo' AND p.name = 'Batata simples';`,
  );
  const response = await request.post("/api/v1/stores/xgordo/orders", {
    data: {
      customerName: "Cliente do Painel",
      customerPhone: "62999998888",
      customerCpf: "52998224725",
      fulfillment: "pickup",
      items: [
        {
          productId: menu.rows[0].id,
          selection: {},
          quantity: 2,
          note: "bem crocante",
        },
      ],
    },
  });
  const created = await response.json();
  // O pagamento chega pelo webhook do Asaas; aqui ele é marcado direto.
  await query(
    "UPDATE orders SET status = 'paid', paid_at = now() WHERE id = $1;",
    [created.id],
  );
  return created;
}

function column(page, title) {
  return page.getByRole("region", { name: new RegExp(`^${title}`) });
}

test("a chapa leva o pedido pago até a entrega no balcão", async ({
  page,
  request,
}) => {
  const created = await placePaidOrder(request);
  await signIn(page, PASSWORD);
  const card = (where) =>
    column(page, where).getByRole("article", {
      name: `#${created.number}`,
    });

  await expect(card("Novos")).toBeVisible();
  await expect(card("Novos").getByText("2× Batata simples")).toBeVisible();
  await expect(card("Novos").getByText("Obs.: bem crocante")).toBeVisible();

  await card("Novos").getByRole("button", { name: "Começar" }).click();
  await expect(card("Na chapa")).toBeVisible();

  await card("Na chapa").getByRole("button", { name: "Pronto" }).click();
  await expect(card("Prontos")).toBeVisible();

  await card("Prontos")
    .getByRole("button", { name: "Entregue no balcão" })
    .click();
  await expect(
    page.getByRole("article", { name: `#${created.number}` }),
  ).toBeHidden();
});
