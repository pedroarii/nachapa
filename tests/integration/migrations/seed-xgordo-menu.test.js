import { existsSync } from "node:fs";
import menu from "models/menu.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

let xgordoMenu;
let products;

function findProduct(name) {
  return products.find((product) => product.name === name);
}

function findGroup(productName, groupName) {
  return findProduct(productName).option_groups.find(
    (group) => group.name === groupName,
  );
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  const xgordo = await store.findOneBySlug("xgordo");
  xgordoMenu = await menu.getMenu(xgordo.id);
  products = xgordoMenu.flatMap((category) => category.products);
});

describe("XGordo menu seed", () => {
  test("uses the display name confirmed by the owner", async () => {
    const xgordo = await store.findOneBySlug("xgordo");

    expect(xgordo.name).toBe("X Gordo Express");
  });

  test("registers the categories in menu order", () => {
    expect(xgordoMenu.map((category) => category.name)).toEqual([
      "Sanduíches tradicionais",
      "Sanduíches gourmet (GG)",
      "Outros sanduíches",
      "Batatas",
      "Bebidas",
      "Sucos e cremes",
      "Sobremesas",
      "Molhos extras",
    ]);
  });

  test("registers every product with its price in cents", () => {
    expect(products).toHaveLength(37);
    expect(findProduct("X-Salada").price_cents).toBe(1900);
    expect(findProduct("X-Gordo").price_cents).toBe(4000);
    expect(findProduct("GG Supremo").price_cents).toBe(2500);
    expect(findProduct("Sukita 2L").price_cents).toBe(1200);
    expect(findProduct("Suco de uva Del Valle 450ml").price_cents).toBe(500);
    expect(findProduct("Sachê de barbecue").price_cents).toBe(100);
    expect(findProduct("X-Cheddar")).toBeUndefined();
  });

  test("requires choosing the meat on traditional sandwiches", () => {
    const meat = findGroup("X-Tudo", "Escolha a carne");

    expect(meat).toMatchObject({ min_select: 1, max_select: 1 });
    expect(
      meat.options.map(({ name, price_cents }) => [name, price_cents]),
    ).toEqual([
      ["Hambúrguer", 0],
      ["Frango", 100],
      ["Filé mignon", 600],
    ]);
    expect(findGroup("GG Kids", "Escolha a carne")).toBeUndefined();
  });

  test("allows up to 4 combos on the X-Gordo and 1 on the others", () => {
    expect(findGroup("X-Gordo", "Combo")).toMatchObject({
      max_select: 4,
      allow_repeat: true,
    });
    expect(findGroup("X-Bacon", "Combo").max_select).toBe(1);
    expect(findGroup("GG Duplo", "Combo").max_select).toBe(1);
  });

  test("allows up to 10 repeatable extras and 2 courtesies", () => {
    expect(findGroup("X-Bauru", "Adicionais")).toMatchObject({
      min_select: 0,
      max_select: 10,
      allow_repeat: true,
    });
    expect(
      findGroup("X-Bauru", "Adicionais").options.find(
        (option) => option.name === "Cheddar",
      ).price_cents,
    ).toBe(500);
    expect(findGroup("X-Bauru", "Cortesia")).toMatchObject({
      min_select: 0,
      max_select: 2,
      allow_repeat: false,
    });
  });

  test("sells the Coca-Cola 1L only for pickup", () => {
    expect(findProduct("Coca-Cola 1L").pickup_only).toBe(true);
    expect(findProduct("Coca-Cola 600ml").pickup_only).toBe(false);
  });

  test("points product images to files that exist in public/", () => {
    const images = products.map((product) => product.image_url).filter(Boolean);

    expect(images.length).toBeGreaterThan(0);
    for (const image of images) {
      expect(existsSync(`public${image}`)).toBe(true);
    }
  });
});
