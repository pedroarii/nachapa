import { AsaasError } from "infra/asaas.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import payment from "models/payment.js";
import store from "models/store.js";
import handler from "pages/api/v1/stores/[slug]/orders/[id]/pix.js";

jest.mock("models/payment.js", () => ({ createPix: jest.fn() }));
jest.mock("models/store.js", () => ({ findOneBySlug: jest.fn() }));

const pix = {
  payload: "00020101021226820014br.gov.bcb.pix",
  encoded_image: "iVBORw0KGgo=",
  expires_at: "2026-12-04 23:59:59",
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

async function call(method = "POST") {
  const response = createResponse();
  await handler(
    { method, query: { slug: "xgordo", id: "order-id" }, body: {} },
    response,
  );
  return response;
}

const originalFlag = process.env.ORDERING_ENABLED;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.ORDERING_ENABLED = "true";
  store.findOneBySlug.mockResolvedValue({ id: "store-id", slug: "xgordo" });
  payment.createPix.mockResolvedValue(pix);
});

afterAll(() => {
  if (originalFlag === undefined) delete process.env.ORDERING_ENABLED;
  else process.env.ORDERING_ENABLED = originalFlag;
});

describe("POST /api/v1/stores/[slug]/orders/[id]/pix", () => {
  test("returns the PIX of the store's order without caching", async () => {
    const response = await call();

    expect(payment.createPix).toHaveBeenCalledWith("store-id", "order-id");
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual(pix);
    expect(response.headers["Cache-Control"]).toBe("no-store");
  });

  test("only accepts POST", async () => {
    const response = await call("GET");

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("POST");
    expect(payment.createPix).not.toHaveBeenCalled();
  });

  test("does not exist while ordering is off", async () => {
    process.env.ORDERING_ENABLED = "false";

    const response = await call();

    expect(response.statusCode).toBe(404);
    expect(payment.createPix).not.toHaveBeenCalled();
  });

  test.each([
    [new NotFoundError("Pedido não encontrado."), 404],
    [new ValidationError("Este pedido não está aguardando pagamento."), 400],
  ])("answers %p with its status", async (error, statusCode) => {
    payment.createPix.mockRejectedValue(error);

    const response = await call();

    expect(response.statusCode).toBe(statusCode);
    expect(response.body).toEqual({ error: error.message });
  });

  test("answers 502 when Asaas fails, logging only the message", async () => {
    const error = new AsaasError("O CPF informado é inválido.", {
      statusCode: 400,
    });
    payment.createPix.mockRejectedValue(error);
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await call();

    expect(response.statusCode).toBe(502);
    expect(response.body).toEqual({
      error: "Não foi possível gerar o PIX agora. Tente de novo.",
    });
    expect(log).toHaveBeenCalledWith(
      "Falha ao gerar o PIX:",
      "O CPF informado é inválido.",
    );
    log.mockRestore();
  });

  test("answers 500 on any other error", async () => {
    payment.createPix.mockRejectedValue(new Error("banco fora do ar"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await call();

    expect(response.statusCode).toBe(500);
    expect(response.body).toEqual({
      error: "Não foi possível gerar o PIX agora. Tente de novo.",
    });
    log.mockRestore();
  });
});
