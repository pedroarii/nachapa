import { NotFoundError } from "infra/errors.js";
import order from "models/order.js";
import store from "models/store.js";
import handler from "pages/api/v1/stores/[slug]/orders/[id]/index.js";

jest.mock("models/order.js", () => ({ findStatus: jest.fn() }));
jest.mock("models/store.js", () => ({ findOneBySlug: jest.fn() }));

const found = { id: "order-id", number: 7, status: "paid" };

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

async function call(method = "GET") {
  const response = createResponse();
  await handler(
    { method, query: { slug: "xgordo", id: "order-id" } },
    response,
  );
  return response;
}

const originalFlag = process.env.ORDERING_ENABLED;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.ORDERING_ENABLED = "true";
  store.findOneBySlug.mockResolvedValue({ id: "store-id", slug: "xgordo" });
  order.findStatus.mockResolvedValue(found);
});

afterAll(() => {
  if (originalFlag === undefined) delete process.env.ORDERING_ENABLED;
  else process.env.ORDERING_ENABLED = originalFlag;
});

describe("GET /api/v1/stores/[slug]/orders/[id]", () => {
  test("returns the order status without caching", async () => {
    const response = await call();

    expect(order.findStatus).toHaveBeenCalledWith("store-id", "order-id");
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual(found);
    expect(response.headers["Cache-Control"]).toBe("no-store");
  });

  test("only accepts GET", async () => {
    const response = await call("POST");

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("GET");
  });

  test("does not exist while ordering is off", async () => {
    process.env.ORDERING_ENABLED = "false";

    const response = await call();

    expect(response.statusCode).toBe(404);
    expect(order.findStatus).not.toHaveBeenCalled();
  });

  test("answers 404 for an order it cannot find", async () => {
    order.findStatus.mockRejectedValue(
      new NotFoundError("Pedido não encontrado."),
    );

    const response = await call();

    expect(response.statusCode).toBe(404);
    expect(response.body).toEqual({ error: "Pedido não encontrado." });
  });

  test("answers 500 on any other error", async () => {
    order.findStatus.mockRejectedValue(new Error("banco fora do ar"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await call();

    expect(response.statusCode).toBe(500);
    expect(log).toHaveBeenCalledWith(
      "Falha ao consultar o pedido:",
      "banco fora do ar",
    );
    log.mockRestore();
  });
});
