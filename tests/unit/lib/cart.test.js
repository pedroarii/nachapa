import {
  addToCart,
  cartLines,
  cartSummary,
  indexProducts,
  optionLabels,
  parseStoredCart,
  removeFromCart,
  setLineQuantity,
} from "lib/cart.js";
import { MAX_QUANTITY } from "lib/item.js";

const carne = {
  id: "carne",
  name: "Escolha a carne",
  min_select: 1,
  max_select: 1,
  allow_repeat: false,
  options: [
    { id: "hamburguer", name: "Hambúrguer", price_cents: 0 },
    { id: "frango", name: "Frango", price_cents: 100 },
  ],
};

const adicionais = {
  id: "adicionais",
  name: "Adicionais",
  min_select: 0,
  max_select: 10,
  allow_repeat: true,
  options: [
    { id: "bacon", name: "Bacon", price_cents: 600 },
    { id: "cheddar", name: "Cheddar", price_cents: 500 },
  ],
};

const xSalada = {
  id: "x-salada",
  name: "X-Salada",
  price_cents: 1900,
  option_groups: [carne, adicionais],
};

const agua = {
  id: "agua",
  name: "Água",
  price_cents: 400,
  option_groups: [],
};

const categories = [
  { id: "lanches", name: "Lanches", products: [xSalada] },
  { id: "bebidas", name: "Bebidas", products: [agua] },
];

const products = indexProducts(categories);

const comFrango = {
  selection: { carne: { frango: 1 }, adicionais: { bacon: 2 } },
  quantity: 1,
  note: "",
};

describe("addToCart", () => {
  test("adds a new line with the product, selection, note and quantity", () => {
    const cart = addToCart([], xSalada, { ...comFrango, note: " sem cebola " });

    expect(cart).toEqual([
      {
        key: expect.any(String),
        productId: "x-salada",
        selection: comFrango.selection,
        note: "sem cebola",
        quantity: 1,
      },
    ]);
  });

  test("merges the same item into one line, ignoring option order", () => {
    const first = addToCart([], xSalada, comFrango);
    const cart = addToCart(first, xSalada, {
      selection: { adicionais: { bacon: 2 }, carne: { frango: 1 } },
      quantity: 2,
      note: "",
    });

    expect(cart).toHaveLength(1);
    expect(cart[0].quantity).toBe(3);
  });

  test("keeps items with a different note or selection apart", () => {
    let cart = addToCart([], xSalada, comFrango);
    cart = addToCart(cart, xSalada, { ...comFrango, note: "bem passado" });
    cart = addToCart(cart, xSalada, {
      ...comFrango,
      selection: { carne: { hamburguer: 1 } },
    });

    expect(cart).toHaveLength(3);
  });

  test("caps a merged line at the maximum quantity", () => {
    const cart = addToCart(
      addToCart([], agua, { selection: {}, quantity: MAX_QUANTITY }),
      agua,
      { selection: {}, quantity: 5 },
    );

    expect(cart[0].quantity).toBe(MAX_QUANTITY);
  });

  test("refuses an item that breaks the product rules", () => {
    expect(() =>
      addToCart([], xSalada, { selection: {}, quantity: 1 }),
    ).toThrow("Escolha a carne: selecione 1 opção.");
  });

  test("does not change the cart it receives", () => {
    const cart = Object.freeze(
      addToCart([], agua, { selection: {}, quantity: 1 }),
    );

    addToCart(cart, agua, { selection: {}, quantity: 1 });

    expect(cart[0].quantity).toBe(1);
  });
});

describe("setLineQuantity and removeFromCart", () => {
  const cart = addToCart(
    addToCart([], agua, { selection: {}, quantity: 2 }),
    xSalada,
    comFrango,
  );
  const [aguaLine, lancheLine] = cart;

  test("changes the quantity of one line", () => {
    const updated = setLineQuantity(cart, aguaLine.key, 5);

    expect(updated.map((line) => line.quantity)).toEqual([5, 1]);
  });

  test("removes the line when the quantity drops to zero", () => {
    expect(setLineQuantity(cart, aguaLine.key, 0)).toEqual([lancheLine]);
  });

  test("keeps the quantity within the maximum", () => {
    const updated = setLineQuantity(cart, aguaLine.key, MAX_QUANTITY + 3);

    expect(updated[0].quantity).toBe(MAX_QUANTITY);
  });

  test("removes a line by key", () => {
    expect(removeFromCart(cart, lancheLine.key)).toEqual([aguaLine]);
  });
});

describe("cartLines and cartSummary", () => {
  test("prices each line from the current menu", () => {
    const cart = addToCart(
      addToCart([], xSalada, { ...comFrango, quantity: 2 }),
      agua,
      { selection: {}, quantity: 3 },
    );

    const lines = cartLines(cart, products);

    // (19,00 + 1,00 + 2 × 6,00) × 2 e 4,00 × 3
    expect(lines.map((line) => line.totalCents)).toEqual([6400, 1200]);
    expect(lines[0].product).toBe(xSalada);
    expect(cartSummary(lines)).toEqual({ count: 5, totalCents: 7600 });
  });

  test("drops lines whose product left the menu or whose options changed", () => {
    const cart = [
      ...addToCart([], agua, { selection: {}, quantity: 1 }),
      {
        key: "sumiu",
        productId: "x-tudo",
        selection: {},
        note: "",
        quantity: 1,
      },
      {
        key: "mudou",
        productId: "x-salada",
        selection: { carne: { picanha: 1 } },
        note: "",
        quantity: 1,
      },
    ];

    expect(cartLines(cart, products).map((line) => line.productId)).toEqual([
      "agua",
    ]);
  });

  test("is empty for an empty cart", () => {
    expect(cartSummary(cartLines([], products))).toEqual({
      count: 0,
      totalCents: 0,
    });
  });
});

describe("optionLabels", () => {
  test("lists the chosen options in menu order, with repeats", () => {
    expect(
      optionLabels(xSalada, {
        adicionais: { cheddar: 1, bacon: 2 },
        carne: { frango: 1 },
      }),
    ).toEqual(["Frango", "2× Bacon", "Cheddar"]);
  });
});

describe("parseStoredCart", () => {
  test("restores a saved cart", () => {
    const cart = addToCart([], xSalada, { ...comFrango, note: "sem cebola" });

    expect(parseStoredCart(JSON.stringify(cart))).toEqual(cart);
  });

  test.each([
    null,
    "",
    "{quebrado",
    "{}",
    '"texto"',
    JSON.stringify([{ productId: 1, quantity: 1 }]),
  ])("returns an empty cart for invalid data %p", (stored) => {
    expect(parseStoredCart(stored)).toEqual([]);
  });

  test("keeps only the well-formed lines", () => {
    const [good] = addToCart([], agua, { selection: {}, quantity: 1 });
    const stored = JSON.stringify([
      good,
      { ...good, key: "a", quantity: 0 },
      { ...good, key: "b", selection: null },
      { ...good, key: "c", note: 42 },
      "lixo",
    ]);

    expect(parseStoredCart(stored)).toEqual([good]);
  });
});
