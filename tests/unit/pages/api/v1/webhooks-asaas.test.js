import payment from "models/payment.js";
import handler from "pages/api/v1/webhooks/asaas.js";

jest.mock("models/payment.js", () => ({ handleWebhook: jest.fn() }));

const TOKEN = "t".repeat(64);
const event = { id: "evt_1", event: "PAYMENT_RECEIVED", payment: {} };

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

async function call({ method = "POST", token = TOKEN, body = event } = {}) {
  const response = createResponse();
  const headers = token === null ? {} : { "asaas-access-token": token };
  await handler({ method, headers, body }, response);
  return response;
}

const originalToken = process.env.ASAAS_WEBHOOK_TOKEN;

beforeEach(() => {
  jest.resetAllMocks();
  process.env.ASAAS_WEBHOOK_TOKEN = TOKEN;
  payment.handleWebhook.mockResolvedValue({ outcome: "paid" });
});

afterAll(() => {
  if (originalToken === undefined) delete process.env.ASAAS_WEBHOOK_TOKEN;
  else process.env.ASAAS_WEBHOOK_TOKEN = originalToken;
});

describe("POST /api/v1/webhooks/asaas", () => {
  test("hands the event to the payment model and answers 200", async () => {
    const response = await call();

    expect(payment.handleWebhook).toHaveBeenCalledWith(event);
    expect(response.statusCode).toBe(200);
    expect(response.body).toEqual({ received: true });
  });

  test("only accepts POST", async () => {
    const response = await call({ method: "GET" });

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("POST");
  });

  test.each([
    ["without the token", null],
    ["with a wrong token", "x".repeat(64)],
    ["with a token of another size", "curto"],
  ])("refuses a call %s", async (_, token) => {
    const response = await call({ token });

    expect(response.statusCode).toBe(401);
    expect(payment.handleWebhook).not.toHaveBeenCalled();
  });

  test("refuses everything when the token is not configured", async () => {
    delete process.env.ASAAS_WEBHOOK_TOKEN;
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await call({ token: "" });

    expect(response.statusCode).toBe(503);
    expect(payment.handleWebhook).not.toHaveBeenCalled();
    log.mockRestore();
  });

  // 500 faz o Asaas reenviar o aviso mais tarde, sem perder o pagamento.
  test("answers 500 when saving fails, so Asaas tries again", async () => {
    payment.handleWebhook.mockRejectedValue(new Error("banco fora do ar"));
    const log = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await call();

    expect(response.statusCode).toBe(500);
    expect(log).toHaveBeenCalledWith(
      "Falha ao processar o webhook do Asaas:",
      "banco fora do ar",
    );
    log.mockRestore();
  });
});
