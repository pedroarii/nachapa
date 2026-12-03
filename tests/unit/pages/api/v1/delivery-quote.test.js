import cep from "infra/cep.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import delivery from "models/delivery.js";
import store from "models/store.js";
import handler from "pages/api/v1/stores/[slug]/delivery-quote.js";

jest.mock("infra/cep.js", () => ({ lookup: jest.fn() }));
jest.mock("models/delivery.js", () => ({
  findZones: jest.fn(),
  listZones: jest.fn(),
}));
jest.mock("models/store.js", () => ({ findOneBySlug: jest.fn() }));

const address = {
  cep: "74210010",
  street: "Avenida T 2",
  neighborhood: "Setor Bueno",
  city: "Goiânia",
  state: "GO",
};

function createResponse() {
  const response = {
    statusCode: undefined,
    headers: {},
    body: undefined,
    status: jest.fn((code) => {
      response.statusCode = code;
      return response;
    }),
    setHeader: jest.fn((name, value) => {
      response.headers[name] = value;
    }),
    json: jest.fn((body) => {
      response.body = body;
      return response;
    }),
  };
  return response;
}

function get(query) {
  const response = createResponse();
  return handler(
    { method: "GET", query: { slug: "xgordo", ...query } },
    response,
  ).then(() => response);
}

beforeEach(() => {
  jest.resetAllMocks();
  store.findOneBySlug.mockResolvedValue({
    id: "store-id",
    slug: "xgordo",
    delivery_min_order_cents: 3000,
  });
  cep.lookup.mockResolvedValue(address);
});

describe("GET /api/v1/stores/[slug]/delivery-quote", () => {
  test("returns the address, the zone fees and the minimum order", async () => {
    delivery.findZones.mockResolvedValue([
      {
        id: "z1",
        name: "Jardim Novo Mundo",
        detail: "até a quadra 90",
        city: "Goiânia",
        fee_cents: 500,
        is_active: true,
      },
      {
        id: "z2",
        name: "Jardim Novo Mundo",
        detail: "depois da quadra 90",
        city: "Goiânia",
        fee_cents: 1000,
        is_active: true,
      },
    ]);

    const response = await get({ cep: "74210-010" });

    expect(cep.lookup).toHaveBeenCalledWith("74210-010");
    expect(delivery.findZones).toHaveBeenCalledWith("store-id", address);
    expect(response.statusCode).toBe(200);
    expect(delivery.listZones).not.toHaveBeenCalled();
    expect(response.body).toEqual({
      address,
      matched: true,
      zones: [
        {
          id: "z1",
          name: "Jardim Novo Mundo",
          detail: "até a quadra 90",
          fee_cents: 500,
        },
        {
          id: "z2",
          name: "Jardim Novo Mundo",
          detail: "depois da quadra 90",
          fee_cents: 1000,
        },
      ],
      min_order_cents: 3000,
    });
    expect(response.headers["Cache-Control"]).toMatch(/s-maxage=\d+/);
  });

  test("lists every zone for the customer to choose when the neighborhood does not match", async () => {
    delivery.findZones.mockResolvedValue([]);
    delivery.listZones.mockResolvedValue([
      { id: "z1", name: "Água Branca", detail: "", fee_cents: 400 },
      { id: "z2", name: "Vila Morais", detail: "", fee_cents: 1000 },
    ]);

    const response = await get({ cep: "74210010" });

    expect(delivery.listZones).toHaveBeenCalledWith("store-id");
    expect(response.statusCode).toBe(200);
    expect(response.body).toMatchObject({
      address,
      matched: false,
      zones: [
        { id: "z1", name: "Água Branca", detail: "", fee_cents: 400 },
        { id: "z2", name: "Vila Morais", detail: "", fee_cents: 1000 },
      ],
    });
  });

  test("returns an empty list when the store has no delivery zones", async () => {
    delivery.findZones.mockResolvedValue([]);
    delivery.listZones.mockResolvedValue([]);

    const response = await get({ cep: "74210010" });

    expect(response.body).toMatchObject({ matched: false, zones: [] });
  });

  test("returns 400 for an invalid CEP", async () => {
    cep.lookup.mockRejectedValue(
      new ValidationError("Informe um CEP com 8 números."),
    );

    const response = await get({ cep: "123" });

    expect(response.statusCode).toBe(400);
    expect(response.body).toEqual({ error: "Informe um CEP com 8 números." });
  });

  test.each([
    [
      "store",
      () =>
        store.findOneBySlug.mockRejectedValue(
          new NotFoundError("Loja não encontrada."),
        ),
    ],
    [
      "CEP",
      () =>
        cep.lookup.mockRejectedValue(new NotFoundError("CEP não encontrado.")),
    ],
  ])("returns 404 when the %s does not exist", async (_, arrange) => {
    arrange();

    const response = await get({ cep: "74210010" });

    expect(response.statusCode).toBe(404);
  });

  test("returns 503 without details when the lookup fails", async () => {
    cep.lookup.mockRejectedValue(
      new Error("Não foi possível consultar o CEP agora."),
    );
    jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await get({ cep: "74210010" });

    expect(response.statusCode).toBe(503);
    expect(response.body).toEqual({
      error: "Não foi possível consultar o CEP agora. Tente de novo.",
    });
    expect(response.headers["Cache-Control"]).toBe("no-store");
  });

  test("returns 405 for methods other than GET", async () => {
    const response = createResponse();

    await handler({ method: "POST", query: {} }, response);

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("GET");
  });
});
