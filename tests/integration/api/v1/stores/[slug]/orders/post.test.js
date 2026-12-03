import database from "infra/database.js";
import delivery from "models/delivery.js";
import menu from "models/menu.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

const URL = "http://localhost:3000/api/v1/stores/xgordo/orders";

let products;
let zones;

function findProduct(name) {
  return products.find((product) => product.name === name);
}

function post(body) {
  return fetch(URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function customer(fields = {}) {
  return {
    customerName: "Maria",
    customerPhone: "(62) 99999-8888",
    customerCpf: "529.982.247-25",
    items: [
      { productId: findProduct("Sukita 2L").id, selection: {}, quantity: 1 },
    ],
    ...fields,
  };
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  const xgordo = await store.findOneBySlug("xgordo");
  products = (await menu.getMenu(xgordo.id)).flatMap(
    (category) => category.products,
  );
  zones = await delivery.listZones(xgordo.id);
});

describe("POST /api/v1/stores/[slug]/orders", () => {
  test("creates a pickup order with the menu price", async () => {
    const response = await post(customer({ fulfillment: "pickup" }));

    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      number: 1,
      status: "pending_payment",
      fulfillment: "pickup",
      subtotal_cents: 1200,
      delivery_fee_cents: 0,
      total_cents: 1200,
    });
  });

  test("charges the fee of the chosen neighborhood on delivery", async () => {
    const riviera = zones.find(({ name }) => name === "Conjunto Riviera");
    const xSalada = findProduct("X-Salada");
    const meat = xSalada.option_groups.find(
      (group) => group.name === "Escolha a carne",
    );

    const response = await post(
      customer({
        fulfillment: "delivery",
        deliveryAddress: {
          cep: "74730-010",
          street: "Avenida Liberdade",
          number: "10",
          neighborhood: "Conjunto Riviera",
          zoneId: riviera.id,
        },
        items: [
          {
            productId: xSalada.id,
            selection: { [meat.id]: { [meat.options[0].id]: 1 } },
            quantity: 1,
          },
        ],
      }),
    );
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body).toMatchObject({
      fulfillment: "delivery",
      delivery_zone_name: "Conjunto Riviera",
      delivery_fee_cents: 400,
      total_cents: body.subtotal_cents + 400,
    });

    const saved = await database.query({
      text: "SELECT customer_cpf, delivery_address FROM orders WHERE id = $1;",
      values: [body.id],
    });
    expect(saved.rows[0]).toEqual({
      customer_cpf: "52998224725",
      delivery_address:
        "Avenida Liberdade, 10 - Conjunto Riviera - Goiânia/GO - CEP 74730-010",
    });
  });

  test("returns 400 with the reason when the order is invalid", async () => {
    const response = await post(customer({ customerCpf: "111.111.111-11" }));

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Informe um CPF válido." });
  });

  test("returns 404 for a store that does not exist", async () => {
    const response = await fetch(
      "http://localhost:3000/api/v1/stores/nao-existe/orders",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(customer({ fulfillment: "pickup" })),
      },
    );

    expect(response.status).toBe(404);
  });
});
