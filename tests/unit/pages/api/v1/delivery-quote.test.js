import cep from "infra/cep.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import delivery from "models/delivery.js";
import store from "models/store.js";
import handler from "pages/api/v1/stores/[slug]/delivery-quote.js";

jest.mock("infra/cep.js", () => ({ lookup: jest.fn() }));
jest.mock("models/delivery.js", () => ({ findZone: jest.fn() }));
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
  test("returns the address, the zone fee and the minimum order", async () => {
    delivery.findZone.mockResolvedValue({
      id: "z1",
      name: "Setor Bueno",
      fee_cents: 500,
      store_id: "store-id",
    });

    const response = await get({ cep: "74210-010" });

    expect(cep.lookup).toHaveBeenCalledWith("74210-010");
    expect(delivery.findZone).toHaveBeenCalledWith("store-id", address);
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({
      address,
      zone: { name: "Setor Bueno", fee_cents: 500 },
      min_order_cents: 3000,
    });
    expect(response.headers["Cache-Control"]).toMatch(/s-maxage=\d+/);
  });

  test("returns zone null when the store does not deliver there", async () => {
    delivery.findZone.mockResolvedValue(null);

    const response = await get({ cep: "74210010" });

    expect(response.statusCode).toBe(200);
    expect(response.body.zone).toBeNull();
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
