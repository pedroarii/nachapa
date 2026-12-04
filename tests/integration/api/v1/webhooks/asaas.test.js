import database from "infra/database.js";
import menu from "models/menu.js";
import order from "models/order.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

const URL = "http://localhost:3000/api/v1/webhooks/asaas";

// O next dev lê o mesmo token do .env.development.local; no CI ele não existe.
const describeWithToken = process.env.ASAAS_WEBHOOK_TOKEN
  ? describe
  : describe.skip;

describeWithToken("POST /api/v1/webhooks/asaas", () => {
  let created;

  beforeAll(async () => {
    await orchestrator.waitForAllServices();
    await orchestrator.clearDatabase();
    await orchestrator.runPendingMigrations();
    const xgordo = await store.findOneBySlug("xgordo");
    const products = (await menu.getMenu(xgordo.id)).flatMap(
      (category) => category.products,
    );
    const sukita = products.find(({ name }) => name === "Sukita 2L");
    created = await order.create(xgordo.id, {
      customerName: "Maria",
      customerPhone: "62999998888",
      customerCpf: "529.982.247-25",
      fulfillment: "pickup",
      items: [{ productId: sukita.id, selection: {}, quantity: 1 }],
    });
    await database.query({
      text: "UPDATE orders SET asaas_payment_id = 'pay_api' WHERE id = $1;",
      values: [created.id],
    });
  });

  function send(token) {
    return fetch(URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "asaas-access-token": token,
      },
      body: JSON.stringify({
        id: "evt_api",
        event: "PAYMENT_RECEIVED",
        payment: {
          id: "pay_api",
          value: 12,
          externalReference: created.id,
        },
      }),
    });
  }

  async function orderStatus() {
    const result = await database.query({
      text: "SELECT status FROM orders WHERE id = $1;",
      values: [created.id],
    });
    return result.rows[0].status;
  }

  test("refuses a call with the wrong token", async () => {
    const response = await send("token-errado");

    expect(response.status).toBe(401);
    expect(await orderStatus()).toBe("pending_payment");
  });

  test("marks the order as paid with the right token", async () => {
    const response = await send(process.env.ASAAS_WEBHOOK_TOKEN);

    expect(response.status).toBe(200);
    expect(await orderStatus()).toBe("paid");
  });
});
