import database from "infra/database.js";
import { ValidationError } from "infra/errors.js";
import delivery from "models/delivery.js";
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

const bueno = {
  name: "Setor Bueno",
  city: "Goiânia",
  state: "GO",
  feeCents: 500,
};

describe("delivery.createZone", () => {
  test("creates an active zone with its fee", async () => {
    const zone = await delivery.createZone(storeA.id, bueno);

    expect(zone).toMatchObject({
      name: "Setor Bueno",
      city: "Goiânia",
      state: "GO",
      fee_cents: 500,
      is_active: true,
    });
  });

  test("rejects the same neighborhood twice in the same city", async () => {
    await delivery.createZone(storeA.id, bueno);

    await expect(
      delivery.createZone(storeA.id, { ...bueno, name: "St. Bueno" }),
    ).rejects.toThrow("Esse bairro já está na área de entrega.");
    await expect(delivery.createZone(storeB.id, bueno)).resolves.toBeDefined();
    await expect(
      delivery.createZone(storeA.id, { ...bueno, city: "Anápolis" }),
    ).resolves.toBeDefined();
  });

  test.each([
    [{ name: " " }, "Informe o nome do bairro."],
    [{ city: "" }, "Informe a cidade."],
    [{ state: "Goiás" }, "Informe a UF com 2 letras."],
    [
      { feeCents: -1 },
      "A taxa de entrega deve ser um valor em centavos de 0 a R$ 1.000,00.",
    ],
    [
      { feeCents: 2.5 },
      "A taxa de entrega deve ser um valor em centavos de 0 a R$ 1.000,00.",
    ],
  ])("rejects invalid input %p", async (fields, message) => {
    const error = await delivery
      .createZone(storeA.id, { ...bueno, ...fields })
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toBe(message);
  });
});

describe("delivery.findZone", () => {
  test("matches the neighborhood ignoring accents and abbreviations", async () => {
    await delivery.createZone(storeA.id, {
      ...bueno,
      name: "Jardim América",
      feeCents: 700,
    });

    const zone = await delivery.findZone(storeA.id, {
      neighborhood: "Jd. America",
      city: "goiania",
    });

    expect(zone).toMatchObject({ name: "Jardim América", fee_cents: 700 });
  });

  test("returns null for another city, another store or an inactive zone", async () => {
    const zone = await delivery.createZone(storeA.id, bueno);
    const address = { neighborhood: "Setor Bueno", city: "Goiânia" };

    expect(
      await delivery.findZone(storeA.id, { ...address, city: "Anápolis" }),
    ).toBeNull();
    expect(await delivery.findZone(storeB.id, address)).toBeNull();

    await database.query({
      text: "UPDATE delivery_zones SET is_active = false WHERE id = $1;",
      values: [zone.id],
    });
    expect(await delivery.findZone(storeA.id, address)).toBeNull();
  });

  test("returns null when the CEP has no neighborhood", async () => {
    await delivery.createZone(storeA.id, bueno);

    expect(
      await delivery.findZone(storeA.id, { neighborhood: "", city: "Goiânia" }),
    ).toBeNull();
  });
});

describe("delivery.listZones", () => {
  test("lists only this store's active zones by name", async () => {
    await delivery.createZone(storeA.id, { ...bueno, name: "Setor Oeste" });
    await delivery.createZone(storeA.id, bueno);
    await delivery.createZone(storeB.id, { ...bueno, name: "Centro" });

    const zones = await delivery.listZones(storeA.id);

    expect(zones.map(({ name }) => name)).toEqual([
      "Setor Bueno",
      "Setor Oeste",
    ]);
  });
});

describe("stores.delivery_min_order_cents", () => {
  test("starts with no minimum order for delivery", async () => {
    const result = await database.query({
      text: "SELECT delivery_min_order_cents FROM stores WHERE id = $1;",
      values: [storeA.id],
    });

    expect(result.rows[0].delivery_min_order_cents).toBe(0);
  });
});
