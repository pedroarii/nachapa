import database from "infra/database.js";
import menu from "models/menu.js";
import order from "models/order.js";
import payment from "models/payment.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

let shop;
let created;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  shop = await store.create({ slug: "loja-a", name: "Loja A" });
  const category = await menu.createCategory(shop.id, { name: "Batatas" });
  const batata = await menu.createProduct(shop.id, {
    categoryId: category.id,
    name: "Batata simples",
    priceCents: 1950,
  });
  created = await order.create(shop.id, {
    customerName: "Maria",
    customerPhone: "62999998888",
    customerCpf: "529.982.247-25",
    fulfillment: "pickup",
    items: [{ productId: batata.id, selection: {}, quantity: 1 }],
  });
  await database.query({
    text: "UPDATE orders SET asaas_payment_id = 'pay_123' WHERE id = $1;",
    values: [created.id],
  });
});

function asaasEvent(fields = {}, paymentFields = {}) {
  return {
    id: "evt_1",
    event: "PAYMENT_RECEIVED",
    dateCreated: "2026-12-04 10:00:00",
    payment: {
      object: "payment",
      id: "pay_123",
      value: 19.5,
      billingType: "PIX",
      status: "RECEIVED",
      externalReference: created.id,
      ...paymentFields,
    },
    ...fields,
  };
}

async function currentOrder() {
  const result = await database.query({
    text: "SELECT status, paid_at FROM orders WHERE id = $1;",
    values: [created.id],
  });
  return result.rows[0];
}

async function savedEvents() {
  const result = await database.query(
    `SELECT asaas_event_id, event, asaas_payment_id, order_id, store_id
       FROM payment_events ORDER BY received_at;`,
  );
  return result.rows;
}

describe("payment.handleWebhook", () => {
  test.each(["PAYMENT_RECEIVED", "PAYMENT_CONFIRMED"])(
    "marks the order as paid on %s",
    async (event) => {
      const result = await payment.handleWebhook(asaasEvent({ event }));

      expect(result).toEqual({ outcome: "paid" });
      const paid = await currentOrder();
      expect(paid.status).toBe("paid");
      expect(paid.paid_at).toBeInstanceOf(Date);
    },
  );

  test("records the event linked to the order and the store", async () => {
    await payment.handleWebhook(asaasEvent());

    expect(await savedEvents()).toEqual([
      {
        asaas_event_id: "evt_1",
        event: "PAYMENT_RECEIVED",
        asaas_payment_id: "pay_123",
        order_id: created.id,
        store_id: shop.id,
      },
    ]);
  });

  test("processes the same event only once", async () => {
    await payment.handleWebhook(asaasEvent());
    const again = await payment.handleWebhook(asaasEvent());

    expect(again).toEqual({ outcome: "duplicate" });
    expect(await savedEvents()).toHaveLength(1);
  });

  test("processes the same event only once when it arrives twice at once", async () => {
    const results = await Promise.all([
      payment.handleWebhook(asaasEvent()),
      payment.handleWebhook(asaasEvent()),
    ]);

    expect(results.map(({ outcome }) => outcome).sort()).toEqual([
      "duplicate",
      "paid",
    ]);
    expect(await savedEvents()).toHaveLength(1);
  });

  test("keeps the order paid when the second confirmation arrives", async () => {
    await payment.handleWebhook(asaasEvent({ event: "PAYMENT_CONFIRMED" }));
    const second = await payment.handleWebhook(
      asaasEvent({ id: "evt_2", event: "PAYMENT_RECEIVED" }),
    );

    expect(second).toEqual({ outcome: "ignored" });
    expect((await currentOrder()).status).toBe("paid");
    expect(await savedEvents()).toHaveLength(2);
  });

  test("records other events without touching the order", async () => {
    const result = await payment.handleWebhook(
      asaasEvent({ event: "PAYMENT_OVERDUE" }),
    );

    expect(result).toEqual({ outcome: "ignored" });
    expect((await currentOrder()).status).toBe("pending_payment");
    expect(await savedEvents()).toHaveLength(1);
  });

  test("records a charge that is not from any order", async () => {
    const result = await payment.handleWebhook(
      asaasEvent({}, { id: "pay_outro", externalReference: null }),
    );

    expect(result).toEqual({ outcome: "ignored" });
    expect(await savedEvents()).toEqual([
      expect.objectContaining({ order_id: null, store_id: null }),
    ]);
  });

  describe("does not mark as paid", () => {
    let warn;

    beforeEach(() => {
      warn = jest.spyOn(console, "warn").mockImplementation(() => {});
    });

    afterEach(() => {
      warn.mockRestore();
    });

    test("a payment with a value different from the order total", async () => {
      const result = await payment.handleWebhook(
        asaasEvent({}, { value: 1.0 }),
      );

      expect(result).toEqual({ outcome: "mismatch" });
      expect((await currentOrder()).status).toBe("pending_payment");
      expect(warn).toHaveBeenCalledWith(
        "Pagamento não confere com o pedido:",
        "pay_123",
      );
    });

    test("a payment that points to another order", async () => {
      const result = await payment.handleWebhook(
        asaasEvent(
          {},
          { externalReference: "00000000-0000-0000-0000-000000000000" },
        ),
      );

      expect(result).toEqual({ outcome: "mismatch" });
      expect((await currentOrder()).status).toBe("pending_payment");
    });
  });

  test.each([
    [null],
    ["texto"],
    [{}],
    [{ id: "evt_1", event: "PAYMENT_RECEIVED" }],
    [{ id: "evt_1", event: "PAYMENT_RECEIVED", payment: { id: 123 } }],
    [{ id: "e".repeat(101), event: "PAYMENT_RECEIVED", payment: { id: "p" } }],
  ])("ignores a malformed event %p without saving it", async (body) => {
    const result = await payment.handleWebhook(body);

    expect(result).toEqual({ outcome: "ignored" });
    expect(await savedEvents()).toHaveLength(0);
  });
});
