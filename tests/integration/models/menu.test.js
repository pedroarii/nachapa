import { ValidationError } from "infra/errors.js";
import menu from "models/menu.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

let storeA;
let storeB;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  storeA = await store.create({ slug: "loja-a", name: "Loja A" });
  storeB = await store.create({ slug: "loja-b", name: "Loja B" });
});

async function createBurgerWithExtras(storeId) {
  const category = await menu.createCategory(storeId, {
    name: "Lanches",
    position: 1,
  });
  const product = await menu.createProduct(storeId, {
    categoryId: category.id,
    name: "X-Gordo",
    description: "Pão, dois hambúrgueres e queijo",
    priceCents: 3290,
  });
  const extras = await menu.createOptionGroup(storeId, {
    name: "Adicionais",
    allowRepeat: true,
  });
  await menu.createOption(storeId, {
    optionGroupId: extras.id,
    name: "Bacon",
    priceCents: 500,
  });
  await menu.attachOptionGroup(storeId, {
    productId: product.id,
    optionGroupId: extras.id,
    minSelect: 0,
    maxSelect: 5,
  });
  return { category, product, extras };
}

describe("menu.getMenu", () => {
  test("returns categories with products, option groups and options", async () => {
    await createBurgerWithExtras(storeA.id);

    const result = await menu.getMenu(storeA.id);

    expect(result).toEqual([
      {
        id: expect.any(String),
        name: "Lanches",
        products: [
          {
            id: expect.any(String),
            name: "X-Gordo",
            description: "Pão, dois hambúrgueres e queijo",
            price_cents: 3290,
            image_url: null,
            pickup_only: false,
            option_groups: [
              {
                id: expect.any(String),
                name: "Adicionais",
                min_select: 0,
                max_select: 5,
                allow_repeat: true,
                options: [
                  { id: expect.any(String), name: "Bacon", price_cents: 500 },
                ],
              },
            ],
          },
        ],
      },
    ]);
  });

  test("orders categories by position", async () => {
    await menu.createCategory(storeA.id, { name: "Bebidas", position: 2 });
    await menu.createCategory(storeA.id, { name: "Lanches", position: 1 });

    const result = await menu.getMenu(storeA.id);

    expect(result.map((category) => category.name)).toEqual([
      "Lanches",
      "Bebidas",
    ]);
  });

  test("uses the limits of each product for the same option group", async () => {
    const { category, extras } = await createBurgerWithExtras(storeA.id);
    const bigBurger = await menu.createProduct(storeA.id, {
      categoryId: category.id,
      name: "X-Gigante",
      priceCents: 4000,
    });
    await menu.attachOptionGroup(storeA.id, {
      productId: bigBurger.id,
      optionGroupId: extras.id,
      minSelect: 1,
      maxSelect: 10,
    });

    const [{ products }] = await menu.getMenu(storeA.id);
    const limits = Object.fromEntries(
      products.map(({ name, option_groups: [group] }) => [
        name,
        [group.min_select, group.max_select],
      ]),
    );

    expect(limits).toEqual({ "X-Gigante": [1, 10], "X-Gordo": [0, 5] });
  });

  test("returns the image and the pickup-only flag of a product", async () => {
    const category = await menu.createCategory(storeA.id, { name: "Bebidas" });
    await menu.createProduct(storeA.id, {
      categoryId: category.id,
      name: "Coca-Cola 1L",
      priceCents: 1200,
      imageUrl: "/stores/xgordo/coca-1l.jpg",
      pickupOnly: true,
    });

    const [{ products }] = await menu.getMenu(storeA.id);

    expect(products[0]).toMatchObject({
      image_url: "/stores/xgordo/coca-1l.jpg",
      pickup_only: true,
    });
  });

  test("hides unavailable products", async () => {
    const { product } = await createBurgerWithExtras(storeA.id);
    await menu.setProductAvailability(storeA.id, product.id, false);

    const [category] = await menu.getMenu(storeA.id);

    expect(category.products).toEqual([]);
  });
});

describe("isolation between stores", () => {
  test("a store does not see the menu of another store", async () => {
    await createBurgerWithExtras(storeA.id);

    expect(await menu.getMenu(storeB.id)).toEqual([]);
  });

  test("rejects a product in a category of another store", async () => {
    const { category } = await createBurgerWithExtras(storeA.id);

    await expect(
      menu.createProduct(storeB.id, {
        categoryId: category.id,
        name: "Intruso",
        priceCents: 100,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test("rejects attaching an option group of another store", async () => {
    const { extras } = await createBurgerWithExtras(storeA.id);
    const otherCategory = await menu.createCategory(storeB.id, {
      name: "Lanches",
    });
    const otherProduct = await menu.createProduct(storeB.id, {
      categoryId: otherCategory.id,
      name: "Lanche B",
      priceCents: 1000,
    });

    await expect(
      menu.attachOptionGroup(storeB.id, {
        productId: otherProduct.id,
        optionGroupId: extras.id,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test("does not change availability of a product of another store", async () => {
    const { product } = await createBurgerWithExtras(storeA.id);

    await menu.setProductAvailability(storeB.id, product.id, false);

    const [category] = await menu.getMenu(storeA.id);
    expect(category.products).toHaveLength(1);
  });
});

describe("validation", () => {
  test.each([12.5, -1, "3290", undefined])(
    "rejects the price %p",
    async (priceCents) => {
      const category = await menu.createCategory(storeA.id, { name: "X" });

      await expect(
        menu.createProduct(storeA.id, {
          categoryId: category.id,
          name: "Lanche",
          priceCents,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    },
  );

  test.each([
    [2, 1],
    [0, 0],
    [-1, 1],
    [0, 1.5],
  ])(
    "rejects attaching with minSelect %p and maxSelect %p",
    async (minSelect, maxSelect) => {
      const { product } = await createBurgerWithExtras(storeA.id);
      const meats = await menu.createOptionGroup(storeA.id, { name: "Carne" });

      await expect(
        menu.attachOptionGroup(storeA.id, {
          productId: product.id,
          optionGroupId: meats.id,
          minSelect,
          maxSelect,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
    },
  );

  test.each([
    "javascript:alert(1)",
    "http://inseguro.com/a.jpg",
    "foto.jpg",
    42,
  ])("rejects the image url %p", async (imageUrl) => {
    const category = await menu.createCategory(storeA.id, { name: "X" });

    await expect(
      menu.createProduct(storeA.id, {
        categoryId: category.id,
        name: "Lanche",
        priceCents: 1000,
        imageUrl,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test("rejects an empty name", async () => {
    await expect(
      menu.createCategory(storeA.id, { name: "  " }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
