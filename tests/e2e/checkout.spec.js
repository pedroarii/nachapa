import { expect, test } from "@playwright/test";
import pg from "pg";

const STORE_SLUG = "xgordo";

let zones;

// O endereço do CEP vem de serviços de fora (BrasilAPI e ViaCEP). Para o teste
// não cair junto com eles, a cotação é montada aqui com os bairros do banco; o
// pedido em si passa pela API de verdade, que confere o bairro e a taxa.
test.beforeAll(async () => {
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  await client.connect();
  try {
    const result = await client.query({
      text: `SELECT z.id, z.name, z.detail, z.fee_cents
               FROM delivery_zones z JOIN stores s ON s.id = z.store_id
              WHERE s.slug = $1 AND z.is_active
              ORDER BY z.name, z.fee_cents, z.detail;`,
      values: [STORE_SLUG],
    });
    zones = result.rows;
  } finally {
    await client.end();
  }
});

function zoneNamed(name, detail = "") {
  return zones.find((zone) => zone.name === name && zone.detail === detail);
}

async function fakeQuote(page, { neighborhood, matched }) {
  await page.route(`**/api/v1/stores/${STORE_SLUG}/delivery-quote?*`, (route) =>
    route.fulfill({
      json: {
        address: {
          cep: "74730010",
          street: "Rua R 1",
          neighborhood,
          city: "Goiânia",
          state: "GO",
        },
        matched,
        zones: matched ? [zoneNamed(neighborhood)] : zones,
        min_order_cents: 0,
      },
    }),
  );
}

const PIX = {
  payload: "00020101021226820014br.gov.bcb.pix2560pix.asaas.com/qr/teste",
  // PNG de 1×1 pixel: o teste confere que a imagem aparece, não o desenho.
  encoded_image:
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  expires_at: "2026-12-04 23:59:59",
};

// O PIX de verdade depende do sandbox do Asaas; aqui as respostas são
// simuladas, uma por chamada, e a última se repete.
async function fakePix(page, responses = [{ json: PIX }]) {
  let call = 0;
  await page.route(`**/api/v1/stores/${STORE_SLUG}/orders/*/pix`, (route) => {
    const response = responses[Math.min(call, responses.length - 1)];
    call += 1;
    return route.fulfill(response);
  });
}

test.beforeEach(async ({ page }) => {
  await fakePix(page);
});

async function addBatataAndCheckout(page) {
  await page.goto("/");
  await page
    .getByRole("button", { name: "Batata simples", exact: true })
    .click();
  await page.getByRole("button", { name: /^Adicionar R\$/ }).click();
  await page.getByRole("button", { name: /Ver sacola/ }).click();
  await page.getByRole("button", { name: /Finalizar pedido/ }).click();
  await expect(
    page.getByRole("heading", { name: "Finalizar pedido" }),
  ).toBeVisible();
}

async function fillCustomer(page) {
  await page.getByLabel("Nome").fill("Maria Teste");
  await page.getByLabel("WhatsApp").fill("62999998888");
  await page.getByLabel("CPF").fill("52998224725");
}

async function placeOrder(page, total) {
  await page.getByRole("button", { name: `Fazer pedido ${total}` }).click();
  await expect(
    page.getByRole("heading", { name: /Pedido nº \d+ recebido/ }),
  ).toBeVisible();
}

test("pedido para retirar no balcão", async ({ page }) => {
  await addBatataAndCheckout(page);
  await fillCustomer(page);
  await page.getByRole("radio", { name: "Retirar no balcão" }).check();

  await placeOrder(page, "R$ 15,00");

  await expect(
    page.getByText("Total de R$ 15,00, para retirar no balcão."),
  ).toBeVisible();
});

test("entrega no bairro achado pelo CEP cobra a taxa dele", async ({
  page,
}) => {
  await fakeQuote(page, { neighborhood: "Conjunto Riviera", matched: true });
  await addBatataAndCheckout(page);
  await fillCustomer(page);
  await page.getByRole("radio", { name: "Entrega" }).check();
  await page.getByLabel("CEP").fill("74730010");

  await expect(page.getByLabel("Rua")).toHaveValue("Rua R 1");
  await expect(page.getByText("Entrega R$ 4,00")).toBeVisible();
  await page.getByLabel("Número").fill("12");

  await placeOrder(page, "R$ 19,00");

  await expect(
    page.getByText("Total de R$ 19,00, com entrega no Conjunto Riviera."),
  ).toBeVisible();
});

test("CEP com bairro fora da lista deixa o cliente escolher o bairro", async ({
  page,
}) => {
  await fakeQuote(page, { neighborhood: "Jardim Califórnia", matched: false });
  await addBatataAndCheckout(page);
  await fillCustomer(page);
  await page.getByRole("radio", { name: "Entrega" }).check();
  await page.getByLabel("CEP").fill("74730010");
  await page.getByLabel("Número").fill("12");

  await expect(
    page.getByText("Não achamos “Jardim Califórnia” na nossa lista."),
  ).toBeVisible();
  await page.getByRole("radio", { name: /Vila Galvão/ }).check();

  await placeOrder(page, "R$ 22,00");

  await expect(
    page.getByText("Total de R$ 22,00, com entrega no Vila Galvão."),
  ).toBeVisible();
});

test.describe("pagamento por PIX", () => {
  test.use({ permissions: ["clipboard-read", "clipboard-write"] });

  test("mostra o QR Code e copia o código do PIX", async ({ page }) => {
    await addBatataAndCheckout(page);
    await fillCustomer(page);
    await page.getByRole("radio", { name: "Retirar no balcão" }).check();
    await placeOrder(page, "R$ 15,00");

    await expect(
      page.getByRole("img", { name: "QR Code do PIX" }),
    ).toBeVisible();
    await expect(page.getByLabel("PIX copia e cola")).toHaveValue(PIX.payload);
    await expect(page.getByText("Pague até 04/12 às 23:59")).toBeVisible();

    await page.getByRole("button", { name: "Copiar código" }).click();

    await expect(page.getByRole("button", { name: "Copiado!" })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      PIX.payload,
    );
  });

  test("avisa quando o pagamento cai", async ({ page }) => {
    let paid = false;
    await page.route(
      new RegExp(`/api/v1/stores/${STORE_SLUG}/orders/[0-9a-f-]+$`),
      async (route) => {
        const response = await route.fetch();
        const order = await response.json();
        return route.fulfill({
          json: { ...order, status: paid ? "paid" : order.status },
        });
      },
    );
    await addBatataAndCheckout(page);
    await fillCustomer(page);
    await page.getByRole("radio", { name: "Retirar no balcão" }).check();
    await placeOrder(page, "R$ 15,00");
    await expect(
      page.getByRole("img", { name: "QR Code do PIX" }),
    ).toBeVisible();

    paid = true;

    await expect(page.getByText("Pagamento confirmado")).toBeVisible({
      timeout: 10_000,
    });
    await expect(
      page.getByRole("img", { name: "QR Code do PIX" }),
    ).toBeHidden();
  });

  test("deixa tentar de novo quando o PIX não carrega", async ({ page }) => {
    await page.unrouteAll();
    await fakePix(page, [
      {
        status: 502,
        json: { error: "Não foi possível gerar o PIX agora. Tente de novo." },
      },
      { json: PIX },
    ]);
    await addBatataAndCheckout(page);
    await fillCustomer(page);
    await page.getByRole("radio", { name: "Retirar no balcão" }).check();
    await placeOrder(page, "R$ 15,00");

    await expect(
      page.getByText("Não foi possível gerar o PIX agora. Tente de novo."),
    ).toBeVisible();
    await page.getByRole("button", { name: "Tentar de novo" }).click();

    await expect(
      page.getByRole("img", { name: "QR Code do PIX" }),
    ).toBeVisible();
  });
});
