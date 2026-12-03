import database from "infra/database.js";
import { ValidationError } from "infra/errors.js";
import menu from "models/menu.js";
import order from "models/order.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

let storeA;
let storeB;
let lanche;
let coca;
let carne;
let adicionais;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  storeA = await store.create({ slug: "loja-a", name: "Loja A" });
  storeB = await store.create({ slug: "loja-b", name: "Loja B" });
  ({ lanche, coca, carne, adicionais } = await createMenu(storeA.id));
});

async function createMenu(storeId) {
  const category = await menu.createCategory(storeId, { name: "Lanches" });
  const lancheProduct = await menu.createProduct(storeId, {
    categoryId: category.id,
    name: "X-Salada",
    priceCents: 1900,
  });
  const cocaProduct = await menu.createProduct(storeId, {
    categoryId: category.id,
    name: "Coca-Cola 1L",
    priceCents: 1200,
    pickupOnly: true,
  });
  const carneGroup = await menu.createOptionGroup(storeId, {
    name: "Escolha a carne",
  });
  const frango = await menu.createOption(storeId, {
    optionGroupId: carneGroup.id,
    name: "Frango",
    priceCents: 100,
  });
  const adicionaisGroup = await menu.createOptionGroup(storeId, {
    name: "Adicionais",
    allowRepeat: true,
  });
  const bacon = await menu.createOption(storeId, {
    optionGroupId: adicionaisGroup.id,
    name: "Bacon",
    priceCents: 600,
  });
  await menu.attachOptionGroup(storeId, {
    productId: lancheProduct.id,
    optionGroupId: carneGroup.id,
    minSelect: 1,
    maxSelect: 1,
  });
  await menu.attachOptionGroup(storeId, {
    productId: lancheProduct.id,
    optionGroupId: adicionaisGroup.id,
    minSelect: 0,
    maxSelect: 10,
    position: 1,
  });
  return {
    lanche: lancheProduct,
    coca: cocaProduct,
    carne: { group: carneGroup, frango },
    adicionais: { group: adicionaisGroup, bacon },
  };
}

function lancheLine(fields = {}) {
  return {
    productId: lanche.id,
    selection: {
      [carne.group.id]: { [carne.frango.id]: 1 },
      [adicionais.group.id]: { [adicionais.bacon.id]: 2 },
    },
    quantity: 2,
    note: "sem cebola",
    ...fields,
  };
}

function pickupOrder(fields = {}) {
  return {
    customerName: "Maria",
    customerPhone: "62999998888",
    fulfillment: "pickup",
    items: [lancheLine()],
    ...fields,
  };
}

describe("order.create", () => {
  test("creates the order from the cart with prices from the menu", async () => {
    const created = await order.create(storeA.id, pickupOrder());

    // (19,00 + 1,00 + 2 × 6,00) × 2
    expect(created).toMatchObject({
      number: 1,
      status: "pending_payment",
      fulfillment: "pickup",
      customer_name: "Maria",
      customer_phone: "62999998888",
      delivery_address: null,
      subtotal_cents: 6400,
      delivery_fee_cents: 0,
      total_cents: 6400,
      items: [
        {
          product_id: lanche.id,
          product_name: "X-Salada",
          unit_price_cents: 3200,
          quantity: 2,
          total_cents: 6400,
          note: "sem cebola",
          options: [
            {
              group_name: "Escolha a carne",
              option_name: "Frango",
              price_cents: 100,
              quantity: 1,
            },
            {
              group_name: "Adicionais",
              option_name: "Bacon",
              price_cents: 600,
              quantity: 2,
            },
          ],
        },
      ],
    });
  });

  test("normalizes the customer name, phone and note", async () => {
    const created = await order.create(
      storeA.id,
      pickupOrder({
        customerName: "  Maria  ",
        customerPhone: "(62) 99999-8888",
        items: [lancheLine({ note: "  bem passado  " })],
      }),
    );

    expect(created.customer_name).toBe("Maria");
    expect(created.customer_phone).toBe("62999998888");
    expect(created.items[0].note).toBe("bem passado");
  });

  test("numbers orders per store without repeating under concurrency", async () => {
    const created = await Promise.all(
      Array.from({ length: 5 }, () => order.create(storeA.id, pickupOrder())),
    );
    const { coca: cocaB } = await createMenu(storeB.id);
    const otherStore = await order.create(
      storeB.id,
      pickupOrder({
        items: [{ productId: cocaB.id, selection: {}, quantity: 1 }],
      }),
    );

    expect(created.map(({ number }) => number).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(otherStore.number).toBe(1);
  });

  test("delivers to the given address", async () => {
    const created = await order.create(
      storeA.id,
      pickupOrder({
        fulfillment: "delivery",
        deliveryAddress: "  Rua 1, 100, Centro  ",
      }),
    );

    expect(created).toMatchObject({
      fulfillment: "delivery",
      delivery_address: "Rua 1, 100, Centro",
    });
  });

  describe("rejects", () => {
    async function expectRejected(input, message) {
      const error = await order.create(storeA.id, input).catch((e) => e);

      expect(error).toBeInstanceOf(ValidationError);
      expect(error.message).toBe(message);
      const count = await database.query("SELECT count(*)::int FROM orders;");
      expect(count.rows[0].count).toBe(0);
    }

    test("an empty cart", () =>
      expectRejected(pickupOrder({ items: [] }), "A sacola está vazia."));

    test("a product that is not on this store's menu", async () => {
      const { coca: cocaB } = await createMenu(storeB.id);

      await expectRejected(
        pickupOrder({
          items: [{ productId: cocaB.id, selection: {}, quantity: 1 }],
        }),
        "Um item da sacola não está mais no cardápio. Atualize a página.",
      );
    });

    test("a product that ran out", async () => {
      await menu.setProductAvailability(storeA.id, lanche.id, false);

      await expectRejected(
        pickupOrder(),
        "Um item da sacola não está mais no cardápio. Atualize a página.",
      );
    });

    test("an item that breaks the product rules", () =>
      expectRejected(
        pickupOrder({ items: [lancheLine({ selection: {} })] }),
        "X-Salada: Escolha a carne: selecione 1 opção.",
      ));

    test("a pickup-only product for delivery", () =>
      expectRejected(
        pickupOrder({
          fulfillment: "delivery",
          deliveryAddress: "Rua 1",
          items: [{ productId: coca.id, selection: {}, quantity: 1 }],
        }),
        "Coca-Cola 1L é vendida só para retirada no balcão.",
      ));

    test("more than 30 different lines", () =>
      expectRejected(
        pickupOrder({ items: Array.from({ length: 31 }, () => lancheLine()) }),
        "A sacola pode ter até 30 itens diferentes.",
      ));

    test("delivery without an address", () =>
      expectRejected(
        pickupOrder({ fulfillment: "delivery", deliveryAddress: "  " }),
        "Informe o endereço de entrega.",
      ));

    test.each([
      [{ customerName: " " }, "Informe seu nome."],
      [{ customerPhone: "1234" }, "Informe um telefone com DDD."],
      [{ fulfillment: "drone" }, "Escolha entrega ou retirada."],
      [{ items: "lixo" }, "A sacola está vazia."],
    ])("invalid input %p", (fields, message) =>
      expectRejected(pickupOrder(fields), message),
    );
  });
});
