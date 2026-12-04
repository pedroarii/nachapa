import { NotFoundError, ValidationError } from "infra/errors.js";
import { findStaff } from "lib/staff.js";
import kitchen from "models/kitchen.js";
import listHandler from "pages/api/v1/painel/orders/index.js";
import advanceHandler from "pages/api/v1/painel/orders/[id].js";

jest.mock("lib/staff.js", () => ({ findStaff: jest.fn() }));
jest.mock("models/kitchen.js", () => ({
  listBoard: jest.fn(),
  advance: jest.fn(),
}));

const staff = {
  user: { id: "user-id", name: "Chapeiro" },
  store: { id: "store-id", slug: "xgordo", name: "X Gordo Express" },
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

async function call(handler, request) {
  const response = createResponse();
  await handler({ headers: {}, query: {}, body: {}, ...request }, response);
  return response;
}

const originalFlag = process.env.ORDERING_ENABLED;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.ORDERING_ENABLED = "true";
  findStaff.mockResolvedValue(staff);
});

afterAll(() => {
  if (originalFlag === undefined) delete process.env.ORDERING_ENABLED;
  else process.env.ORDERING_ENABLED = originalFlag;
});

describe("GET /api/v1/painel/orders", () => {
  test("lists the board of the logged-in store, without caching", async () => {
    kitchen.listBoard.mockResolvedValue([{ id: "o1" }]);

    const response = await call(listHandler, { method: "GET" });

    expect(kitchen.listBoard).toHaveBeenCalledWith("store-id");
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({ orders: [{ id: "o1" }] });
    expect(response.headers["Cache-Control"]).toBe("private, no-store");
  });

  test("refuses whoever is not logged in", async () => {
    findStaff.mockResolvedValue(null);

    const response = await call(listHandler, { method: "GET" });

    expect(response.statusCode).toBe(401);
    expect(kitchen.listBoard).not.toHaveBeenCalled();
  });

  test("only accepts GET", async () => {
    const response = await call(listHandler, { method: "POST" });

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("GET");
  });

  test("does not exist while ordering is off", async () => {
    process.env.ORDERING_ENABLED = "false";

    const response = await call(listHandler, { method: "GET" });

    expect(response.statusCode).toBe(404);
    expect(findStaff).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/v1/painel/orders/[id]", () => {
  function advance(body = { status: "preparing" }) {
    return call(advanceHandler, {
      method: "PATCH",
      query: { id: "order-id" },
      body,
    });
  }

  test("moves the order of the logged-in store", async () => {
    kitchen.advance.mockResolvedValue({ id: "order-id", status: "preparing" });

    const response = await advance();

    expect(kitchen.advance).toHaveBeenCalledWith(
      "store-id",
      "order-id",
      "preparing",
    );
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({ id: "order-id", status: "preparing" });
  });

  test("refuses whoever is not logged in", async () => {
    findStaff.mockResolvedValue(null);

    const response = await advance();

    expect(response.statusCode).toBe(401);
    expect(kitchen.advance).not.toHaveBeenCalled();
  });

  test("only accepts PATCH", async () => {
    const response = await call(advanceHandler, { method: "GET" });

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("PATCH");
  });

  test.each([
    [
      new ValidationError("Esse pedido já mudou de etapa. Atualize o painel."),
      409,
    ],
    [new NotFoundError("Pedido não encontrado."), 404],
  ])("answers %p with %i", async (error, statusCode) => {
    kitchen.advance.mockRejectedValue(error);

    const response = await advance();

    expect(response.statusCode).toBe(statusCode);
    expect(response.body).toEqual({ error: error.message });
  });

  test("answers 500 on any other error", async () => {
    kitchen.advance.mockRejectedValue(new Error("banco fora do ar"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await advance();

    expect(response.statusCode).toBe(500);
    expect(log).toHaveBeenCalledWith(
      "Falha ao atualizar o pedido no painel:",
      "banco fora do ar",
    );
    log.mockRestore();
  });
});
