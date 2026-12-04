import database from "infra/database.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import delivery from "models/delivery.js";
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
let novoMundo;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  storeA = await store.create({ slug: "loja-a", name: "Loja A" });
  storeB = await store.create({ slug: "loja-b", name: "Loja B" });
  ({ lanche, coca, carne, adicionais } = await createMenu(storeA.id));
  novoMundo = await delivery.createZone(storeA.id, {
    name: "Jardim Novo Mundo",
    detail: "até a quadra 90",
    city: "Goiânia",
    state: "GO",
    feeCents: 500,
  });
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

function address(fields = {}) {
  return {
    cep: "74705-010",
    street: "Rua 12",
    number: "34",
    complement: "",
    neighborhood: "Jardim Novo Mundo",
    city: "Goiânia",
    state: "GO",
    zoneId: novoMundo.id,
    ...fields,
  };
}

function deliveryOrder(fields = {}) {
  return pickupOrder({
    fulfillment: "delivery",
    deliveryAddress: address(),
    ...fields,
  });
}

function pickupOrder(fields = {}) {
  return {
    customerName: "Maria",
    customerPhone: "62999998888",
    customerCpf: "529.982.247-25",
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
      customer_cpf: "52998224725",
      delivery_address: null,
      delivery_cep: null,
      delivery_zone_name: null,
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

  test("delivers to the chosen zone and charges its fee", async () => {
    const created = await order.create(
      storeA.id,
      deliveryOrder({ deliveryAddress: address({ complement: " casa 2 " }) }),
    );

    expect(created).toMatchObject({
      fulfillment: "delivery",
      delivery_address:
        "Rua 12, 34 - casa 2 - Jardim Novo Mundo - Goiânia/GO - CEP 74705-010",
      delivery_cep: "74705010",
      delivery_zone_name: "Jardim Novo Mundo (até a quadra 90)",
      subtotal_cents: 6400,
      delivery_fee_cents: 500,
      total_cents: 6900,
    });
  });

  test("leaves the complement out of the address when there is none", async () => {
    const created = await order.create(storeA.id, deliveryOrder());

    expect(created.delivery_address).toBe(
      "Rua 12, 34 - Jardim Novo Mundo - Goiânia/GO - CEP 74705-010",
    );
  });

  test("ignores the delivery address on pickup", async () => {
    const created = await order.create(
      storeA.id,
      pickupOrder({ deliveryAddress: address() }),
    );

    expect(created).toMatchObject({
      delivery_address: null,
      delivery_cep: null,
      delivery_zone_name: null,
      delivery_fee_cents: 0,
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
        deliveryOrder({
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
        deliveryOrder({ deliveryAddress: undefined }),
        "Informe o endereço de entrega.",
      ));

    test("a zone from another store", async () => {
      const otherZone = await delivery.createZone(storeB.id, {
        name: "Setor Bueno",
        city: "Goiânia",
        state: "GO",
        feeCents: 100,
      });

      await expectRejected(
        deliveryOrder({ deliveryAddress: address({ zoneId: otherZone.id }) }),
        "Escolha o bairro da entrega.",
      );
    });

    test("a zone the store no longer serves", async () => {
      await database.query({
        text: "UPDATE delivery_zones SET is_active = false WHERE id = $1;",
        values: [novoMundo.id],
      });

      await expectRejected(deliveryOrder(), "Escolha o bairro da entrega.");
    });

    test.each([
      [{ zoneId: "nao-e-uuid" }, "Escolha o bairro da entrega."],
      [{ zoneId: undefined }, "Escolha o bairro da entrega."],
      [{ cep: "7470" }, "Informe um CEP com 8 números."],
      [{ street: " " }, "Informe a rua."],
      [{ street: "R".repeat(121) }, "Informe a rua."],
      [{ number: "" }, "Informe o número da casa."],
      [{ number: "1".repeat(21) }, "Informe o número da casa."],
      [
        { complement: "c".repeat(81) },
        "O complemento tem no máximo 80 letras.",
      ],
      [{ neighborhood: "B".repeat(121) }, "Informe o bairro."],
    ])("an invalid address %p", (fields, message) =>
      expectRejected(
        deliveryOrder({ deliveryAddress: address(fields) }),
        message,
      ),
    );

    test.each([
      [{ customerName: " " }, "Informe seu nome."],
      [{ customerPhone: "1234" }, "Informe um telefone com DDD."],
      [{ customerCpf: "529.982.247-24" }, "Informe um CPF válido."],
      [{ customerCpf: undefined }, "Informe um CPF válido."],
      [{ fulfillment: "drone" }, "Escolha entrega ou retirada."],
      [{ items: "lixo" }, "A sacola está vazia."],
    ])("invalid input %p", (fields, message) =>
      expectRejected(pickupOrder(fields), message),
    );
  });
});

describe("order.findStatus", () => {
  test("returns only the number and the status of the store's order", async () => {
    const created = await order.create(storeA.id, pickupOrder());

    const found = await order.findStatus(storeA.id, created.id);

    expect(found).toEqual({
      id: created.id,
      number: 1,
      status: "pending_payment",
    });
  });

  test.each([
    ["an order from another store", (created) => [storeB.id, created.id]],
    ["an id that is not a uuid", () => [storeA.id, "nao-e-uuid"]],
    [
      "an order that does not exist",
      () => [storeA.id, "00000000-0000-0000-0000-000000000000"],
    ],
  ])("does not find %s", async (_, args) => {
    const created = await order.create(storeA.id, pickupOrder());

    const error = await order
      .findStatus(...args(created))
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(NotFoundError);
    expect(error.message).toBe("Pedido não encontrado.");
  });
});
