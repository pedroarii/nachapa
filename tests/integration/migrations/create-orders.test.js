import database from "infra/database.js";
import menu from "models/menu.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

const CHECK_VIOLATION = "23514";
const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";
const STRING_TOO_LONG = "22001";

let storeA;
let storeB;
let product;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  storeA = await store.create({ slug: "loja-a", name: "Loja A" });
  storeB = await store.create({ slug: "loja-b", name: "Loja B" });
  const category = await menu.createCategory(storeA.id, { name: "Lanches" });
  product = await menu.createProduct(storeA.id, {
    categoryId: category.id,
    name: "X-Salada",
    priceCents: 1900,
  });
});

async function insertOrder(storeId, fields = {}) {
  const order = {
    number: 1,
    fulfillment: "pickup",
    customer_name: "Maria",
    customer_phone: "62999998888",
    delivery_address: null,
    subtotal_cents: 2000,
    delivery_fee_cents: 0,
    total_cents: 2000,
    ...fields,
  };
  const result = await database.query({
    text: `INSERT INTO orders
             (store_id, number, fulfillment, customer_name, customer_phone,
              delivery_address, subtotal_cents, delivery_fee_cents, total_cents)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING *;`,
    values: [
      storeId,
      order.number,
      order.fulfillment,
      order.customer_name,
      order.customer_phone,
      order.delivery_address,
      order.subtotal_cents,
      order.delivery_fee_cents,
      order.total_cents,
    ],
  });
  return result.rows[0];
}

async function insertItem(storeId, orderId, fields = {}) {
  const item = {
    product_id: product.id,
    product_name: "X-Salada",
    unit_price_cents: 2000,
    quantity: 1,
    total_cents: 2000,
    note: "",
    ...fields,
  };
  const result = await database.query({
    text: `INSERT INTO order_items
             (store_id, order_id, product_id, product_name, unit_price_cents,
              quantity, total_cents, note)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *;`,
    values: [
      storeId,
      orderId,
      item.product_id,
      item.product_name,
      item.unit_price_cents,
      item.quantity,
      item.total_cents,
      item.note,
    ],
  });
  return result.rows[0];
}

async function insertItemOption(storeId, orderItemId, fields = {}) {
  const option = {
    group_name: "Escolha a carne",
    option_name: "Frango",
    price_cents: 100,
    quantity: 1,
    ...fields,
  };
  const result = await database.query({
    text: `INSERT INTO order_item_options
             (store_id, order_item_id, group_name, option_name, price_cents, quantity)
           VALUES ($1, $2, $3, $4, $5, $6)
           RETURNING *;`,
    values: [
      storeId,
      orderItemId,
      option.group_name,
      option.option_name,
      option.price_cents,
      option.quantity,
    ],
  });
  return result.rows[0];
}

function expectCode(promise, code) {
  return expect(promise).rejects.toMatchObject({ code });
}

describe("orders", () => {
  test("starts a new order waiting for payment", async () => {
    const order = await insertOrder(storeA.id);

    expect(order).toMatchObject({
      number: 1,
      status: "pending_payment",
      fulfillment: "pickup",
      total_cents: 2000,
    });
    expect(order.created_at).toBeInstanceOf(Date);
  });

  test("numbers orders per store", async () => {
    await insertOrder(storeA.id, { number: 1 });

    await expect(insertOrder(storeB.id, { number: 1 })).resolves.toBeDefined();
    await expectCode(insertOrder(storeA.id, { number: 1 }), UNIQUE_VIOLATION);
  });

  test("keeps a per-store counter for the next order number", async () => {
    const result = await database.query({
      text: "SELECT order_counter FROM stores WHERE id = $1;",
      values: [storeA.id],
    });

    expect(result.rows[0].order_counter).toBe(0);
  });

  test("requires an address for delivery", async () => {
    await expectCode(
      insertOrder(storeA.id, { fulfillment: "delivery" }),
      CHECK_VIOLATION,
    );
    await expect(
      insertOrder(storeA.id, {
        fulfillment: "delivery",
        delivery_address: "Rua 1, 100, Centro",
        delivery_fee_cents: 500,
        total_cents: 2500,
      }),
    ).resolves.toBeDefined();
  });

  test("requires the total to be subtotal plus delivery fee", async () => {
    await expectCode(
      insertOrder(storeA.id, { total_cents: 1999 }),
      CHECK_VIOLATION,
    );
  });

  test.each([
    ["status", { status: "lost" }],
    ["fulfillment", { fulfillment: "drone" }],
    ["phone", { customer_phone: "abc" }],
    ["name", { customer_name: "   " }],
    ["negative subtotal", { subtotal_cents: -1, total_cents: -1 }],
  ])("rejects an invalid %s", async (_, fields) => {
    const { status, ...insertable } = fields;
    const promise = status
      ? insertOrder(storeA.id).then((order) =>
          database.query({
            text: "UPDATE orders SET status = $1 WHERE id = $2;",
            values: [status, order.id],
          }),
        )
      : insertOrder(storeA.id, insertable);

    await expectCode(promise, CHECK_VIOLATION);
  });
});

describe("order_items", () => {
  test("stores a snapshot of the product with its options", async () => {
    const order = await insertOrder(storeA.id);
    const item = await insertItem(storeA.id, order.id, {
      note: "sem cebola",
    });
    const option = await insertItemOption(storeA.id, item.id);

    expect(item).toMatchObject({
      product_name: "X-Salada",
      unit_price_cents: 2000,
      quantity: 1,
      note: "sem cebola",
    });
    expect(option).toMatchObject({ option_name: "Frango", quantity: 1 });
  });

  test("keeps the item when the product leaves the menu", async () => {
    const order = await insertOrder(storeA.id);
    const item = await insertItem(storeA.id, order.id);

    await database.query({
      text: "DELETE FROM products WHERE id = $1;",
      values: [product.id],
    });

    const result = await database.query({
      text: "SELECT product_id, product_name FROM order_items WHERE id = $1;",
      values: [item.id],
    });
    expect(result.rows[0]).toEqual({
      product_id: null,
      product_name: "X-Salada",
    });
  });

  test("removes items and options together with the order", async () => {
    const order = await insertOrder(storeA.id);
    const item = await insertItem(storeA.id, order.id);
    await insertItemOption(storeA.id, item.id);

    await database.query({
      text: "DELETE FROM orders WHERE id = $1;",
      values: [order.id],
    });

    const result = await database.query(
      "SELECT (SELECT count(*) FROM order_items)::int AS items, (SELECT count(*) FROM order_item_options)::int AS options;",
    );
    expect(result.rows[0]).toEqual({ items: 0, options: 0 });
  });

  test("does not link an item to another store's order or product", async () => {
    const order = await insertOrder(storeA.id);

    await expectCode(
      insertItem(storeB.id, order.id, { product_id: null }),
      FOREIGN_KEY_VIOLATION,
    );
    const orderB = await insertOrder(storeB.id);
    await expectCode(insertItem(storeB.id, orderB.id), FOREIGN_KEY_VIOLATION);
  });

  test("does not link an option to another store's item", async () => {
    const order = await insertOrder(storeA.id);
    const item = await insertItem(storeA.id, order.id);

    await expectCode(
      insertItemOption(storeB.id, item.id),
      FOREIGN_KEY_VIOLATION,
    );
  });

  test.each([
    ["quantity zero", { quantity: 0, total_cents: 0 }],
    ["quantity above 20", { quantity: 21, total_cents: 42000 }],
    ["total that does not match", { quantity: 2, total_cents: 2000 }],
  ])("rejects an item with %s", async (_, fields) => {
    const order = await insertOrder(storeA.id);

    await expectCode(insertItem(storeA.id, order.id, fields), CHECK_VIOLATION);
  });

  test("rejects a note longer than 140 characters", async () => {
    const order = await insertOrder(storeA.id);

    await expectCode(
      insertItem(storeA.id, order.id, { note: "a".repeat(141) }),
      STRING_TOO_LONG,
    );
  });

  test("rejects an option with quantity zero", async () => {
    const order = await insertOrder(storeA.id);
    const item = await insertItem(storeA.id, order.id);

    await expectCode(
      insertItemOption(storeA.id, item.id, { quantity: 0 }),
      CHECK_VIOLATION,
    );
  });
});
