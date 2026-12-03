import { NotFoundError, ValidationError } from "infra/errors.js";
import order from "models/order.js";
import store from "models/store.js";
import handler from "pages/api/v1/stores/[slug]/orders.js";

jest.mock("models/order.js", () => ({ create: jest.fn() }));
jest.mock("models/store.js", () => ({ findOneBySlug: jest.fn() }));

const body = {
  customerName: "Maria",
  customerPhone: "62999998888",
  customerCpf: "52998224725",
  fulfillment: "delivery",
  deliveryAddress: { cep: "74705010", street: "Rua 12", number: "34" },
  items: [{ productId: "p1", selection: {}, quantity: 1 }],
};

const created = {
  id: "order-id",
  number: 7,
  status: "pending_payment",
  fulfillment: "delivery",
  customer_name: "Maria",
  customer_phone: "62999998888",
  customer_cpf: "52998224725",
  delivery_address:
    "Rua 12, 34 - Jardim Novo Mundo - Goiânia/GO - CEP 74705-010",
  delivery_zone_name: "Jardim Novo Mundo (até a quadra 90)",
  subtotal_cents: 6400,
  delivery_fee_cents: 500,
  total_cents: 6900,
  items: [],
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
    json: jest.fn((json) => {
      response.body = json;
      return response;
    }),
  };
  return response;
}

async function post(requestBody = body) {
  const response = createResponse();
  await handler(
    { method: "POST", query: { slug: "xgordo" }, body: requestBody },
    response,
  );
  return response;
}

const originalFlag = process.env.ORDERING_ENABLED;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.ORDERING_ENABLED = "true";
  store.findOneBySlug.mockResolvedValue({ id: "store-id", slug: "xgordo" });
  order.create.mockResolvedValue(created);
});

afterAll(() => {
  if (originalFlag === undefined) delete process.env.ORDERING_ENABLED;
  else process.env.ORDERING_ENABLED = originalFlag;
});

describe("POST /api/v1/stores/[slug]/orders", () => {
  test("creates the order and returns only what the next step needs", async () => {
    const response = await post();

    expect(store.findOneBySlug).toHaveBeenCalledWith("xgordo");
    expect(order.create).toHaveBeenCalledWith("store-id", body);
    expect(response.statusCode).toBe(201);
    expect(response.body).toEqual({
      id: "order-id",
      number: 7,
      status: "pending_payment",
      fulfillment: "delivery",
      delivery_zone_name: "Jardim Novo Mundo (até a quadra 90)",
      subtotal_cents: 6400,
      delivery_fee_cents: 500,
      total_cents: 6900,
    });
    expect(response.headers["Cache-Control"]).toBe("no-store");
  });

  test("passes only the known fields to the model", async () => {
    await post({ ...body, totalCents: 1, deliveryFeeCents: 0 });

    expect(order.create).toHaveBeenCalledWith("store-id", body);
  });

  test.each([undefined, "false", "1"])(
    "returns 404 while ordering is off (%p)",
    async (value) => {
      if (value === undefined) delete process.env.ORDERING_ENABLED;
      else process.env.ORDERING_ENABLED = value;

      const response = await post();

      expect(response.statusCode).toBe(404);
      expect(order.create).not.toHaveBeenCalled();
    },
  );

  test.each([null, "texto", ["lista"]])(
    "returns 400 for a body that is not an object (%p)",
    async (requestBody) => {
      const response = await post(requestBody);

      expect(response.statusCode).toBe(400);
      expect(response.body).toEqual({ error: "Pedido inválido." });
      expect(order.create).not.toHaveBeenCalled();
    },
  );

  test("returns 400 with the validation message", async () => {
    order.create.mockRejectedValue(
      new ValidationError("Escolha o bairro da entrega."),
    );

    const response = await post();

    expect(response.statusCode).toBe(400);
    expect(response.body).toEqual({ error: "Escolha o bairro da entrega." });
  });

  test("returns 404 when the store does not exist", async () => {
    store.findOneBySlug.mockRejectedValue(
      new NotFoundError("Loja não encontrada."),
    );

    const response = await post();

    expect(response.statusCode).toBe(404);
    expect(response.body).toEqual({ error: "Loja não encontrada." });
  });

  test("returns 500 without details and does not log the customer data", async () => {
    order.create.mockRejectedValue(new Error("connection refused"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await post();

    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({
      error: "Não foi possível registrar o pedido. Tente de novo.",
    });
    expect(JSON.stringify(log.mock.calls)).not.toMatch(/52998224725|Maria/);
  });

  test("returns 405 for methods other than POST", async () => {
    const response = createResponse();

    await handler({ method: "GET", query: { slug: "xgordo" } }, response);

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("POST");
  });
});
