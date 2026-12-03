import delivery from "models/delivery.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

let xgordo;

function fees(zones) {
  return zones.map(({ detail, fee_cents }) => [detail, fee_cents]);
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  xgordo = await store.findOneBySlug("xgordo");
});

describe("XGordo delivery zones seed", () => {
  test("registers the 19 zones sent by the owner, all in Goiânia", async () => {
    const zones = await delivery.listZones(xgordo.id);

    expect(zones).toHaveLength(19);
    expect(new Set(zones.map(({ city, state }) => `${city}/${state}`))).toEqual(
      new Set(["Goiânia/GO"]),
    );
  });

  // Nomes como a BrasilAPI e o ViaCEP devolvem para CEPs reais desses bairros.
  test.each([
    ["Conjunto Riviera", 400],
    ["Conjunto Residencial Aruanã I", 400],
    ["Conjunto Residencial Aruanã II", 400],
    ["Conjunto Residencial Aruanã III", 400],
    ["Residencial Sonho Verde", 400],
    ["Residencial Olinda", 400],
    ["Jardim Brasil", 400],
    ["Água Branca", 400],
    ["Parque Santa Maria", 400],
    ["Park Lozandes", 400],
    ["Vila Maria Luiza", 500],
    ["Residencial Vale do Araguaia", 500],
    ["Vila Galvão", 700],
    ["Jardim Goiás", 1000],
    ["Vila Morais", 1000],
    ["Residencial Margarida Procópio", 1000],
    ["Residencial Nova Morada", 1000],
  ])("charges the fee of %p", async (neighborhood, feeCents) => {
    const zones = await delivery.findZones(xgordo.id, {
      neighborhood,
      city: "Goiânia",
    });

    expect(fees(zones)).toEqual([["", feeCents]]);
  });

  test("splits Jardim Novo Mundo at quadra 90", async () => {
    const zones = await delivery.findZones(xgordo.id, {
      neighborhood: "Jardim Novo Mundo",
      city: "Goiânia",
    });

    expect(fees(zones)).toEqual([
      ["até a quadra 90", 500],
      ["depois da quadra 90", 1000],
    ]);
  });

  test.each(["Jardim Califórnia", "Vila Santa Maria - Conjunto Caiçara"])(
    "does not deliver to %p",
    async (neighborhood) => {
      const zones = await delivery.findZones(xgordo.id, {
        neighborhood,
        city: "Goiânia",
      });

      expect(zones).toEqual([]);
    },
  );

  test("does not deliver to a neighborhood with the same name in another city", async () => {
    const zones = await delivery.findZones(xgordo.id, {
      neighborhood: "Jardim Goiás",
      city: "Aparecida de Goiânia",
    });

    expect(zones).toEqual([]);
  });
});
