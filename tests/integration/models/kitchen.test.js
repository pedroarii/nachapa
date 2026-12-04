import database from "infra/database.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import kitchen from "models/kitchen.js";
import menu from "models/menu.js";
import order from "models/order.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

let storeA;
let storeB;
let lanche;
let carne;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  storeA = await store.create({ slug: "loja-a", name: "Loja A" });
  storeB = await store.create({ slug: "loja-b", name: "Loja B" });
  ({ lanche, carne } = await createMenu(storeA.id));
});

async function createMenu(storeId) {
  const category = await menu.createCategory(storeId, { name: "Lanches" });
  const product = await menu.createProduct(storeId, {
    categoryId: category.id,
    name: "X-Salada",
    priceCents: 1900,
  });
  const group = await menu.createOptionGroup(storeId, { name: "Carne" });
  const frango = await menu.createOption(storeId, {
    optionGroupId: group.id,
    name: "Frango",
    priceCents: 100,
  });
  await menu.attachOptionGroup(storeId, {
    productId: product.id,
    optionGroupId: group.id,
    minSelect: 1,
    maxSelect: 1,
  });
  return { lanche: product, carne: { group, frango } };
}

async function placeOrder(storeId, { status = "paid", name = "Maria" } = {}) {
  const created = await order.create(storeId, {
    customerName: name,
    customerPhone: "62999998888",
    customerCpf: "529.982.247-25",
    fulfillment: "pickup",
    items: [
      {
        productId: lanche.id,
        selection: { [carne.group.id]: { [carne.frango.id]: 1 } },
        quantity: 2,
        note: "sem cebola",
      },
    ],
  });
  await database.query({
    text: `UPDATE orders SET status = $1::varchar,
             paid_at = CASE WHEN $1::varchar = 'pending_payment' THEN NULL ELSE now() END
            WHERE id = $2;`,
    values: [status, created.id],
  });
  return created;
}

async function statusOf(orderId) {
  const result = await database.query({
    text: "SELECT status FROM orders WHERE id = $1;",
    values: [orderId],
  });
  return result.rows[0].status;
}

describe("kitchen.listBoard", () => {
  test("lists the store's orders that are in the kitchen, oldest payment first", async () => {
    const first = await placeOrder(storeA.id, { name: "Primeira" });
    const second = await placeOrder(storeA.id, {
      status: "preparing",
      name: "Segunda",
    });

    const board = await kitchen.listBoard(storeA.id);

    expect(board.map(({ id }) => id)).toEqual([first.id, second.id]);
    expect(board[0]).toEqual({
      id: first.id,
      number: 1,
      status: "paid",
      fulfillment: "pickup",
      customer_name: "Primeira",
      customer_phone: "62999998888",
      delivery_address: null,
      delivery_zone_name: null,
      total_cents: 4000,
      paid_at: expect.any(Date),
      items: [
        {
          product_name: "X-Salada",
          quantity: 2,
          note: "sem cebola",
          options: [
            { group_name: "Carne", option_name: "Frango", quantity: 1 },
          ],
        },
      ],
    });
  });

  test("leaves out unpaid, finished and canceled orders and other stores", async () => {
    await placeOrder(storeA.id, { status: "pending_payment" });
    await placeOrder(storeA.id, { status: "completed" });
    await placeOrder(storeA.id, { status: "canceled" });
    await createMenu(storeB.id);

    expect(await kitchen.listBoard(storeA.id)).toEqual([]);
    expect(await kitchen.listBoard(storeB.id)).toEqual([]);
  });
});

describe("kitchen.advance", () => {
  test("moves the order to the next step", async () => {
    const created = await placeOrder(storeA.id);

    const updated = await kitchen.advance(storeA.id, created.id, "preparing");

    expect(updated).toEqual({ id: created.id, status: "preparing" });
    expect(await statusOf(created.id)).toBe("preparing");
  });

  test("finishes a pickup order straight from ready", async () => {
    const created = await placeOrder(storeA.id, { status: "ready" });

    await kitchen.advance(storeA.id, created.id, "completed");

    expect(await statusOf(created.id)).toBe("completed");
  });

  test.each([
    ["skips a step", "paid", "ready"],
    ["goes back", "ready", "preparing"],
    ["sends a pickup order out for delivery", "ready", "out_for_delivery"],
    ["moves an unpaid order", "pending_payment", "preparing"],
    ["uses a status that does not exist", "paid", "voando"],
  ])("refuses when it %s", async (_, from, to) => {
    const created = await placeOrder(storeA.id, { status: from });

    const error = await kitchen
      .advance(storeA.id, created.id, to)
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toBe(
      "Esse pedido já mudou de etapa. Atualize o painel.",
    );
    expect(await statusOf(created.id)).toBe(from);
  });

  test("does not touch another store's order", async () => {
    const created = await placeOrder(storeA.id);

    const error = await kitchen
      .advance(storeB.id, created.id, "preparing")
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(NotFoundError);
    expect(await statusOf(created.id)).toBe("paid");
  });

  test("lets only one of two simultaneous clicks win", async () => {
    const created = await placeOrder(storeA.id);

    const results = await Promise.allSettled([
      kitchen.advance(storeA.id, created.id, "preparing"),
      kitchen.advance(storeA.id, created.id, "preparing"),
    ]);

    expect(results.map(({ status }) => status).sort()).toEqual([
      "fulfilled",
      "rejected",
    ]);
  });
});
