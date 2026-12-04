import asaas from "infra/asaas.js";
import database from "infra/database.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import menu from "models/menu.js";
import order from "models/order.js";
import payment from "models/payment.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

// O Asaas é simulado aqui; a conversa de verdade com o sandbox fica em
// payment-sandbox.test.js.
jest.mock("infra/asaas.js", () => ({
  __esModule: true,
  ...jest.requireActual("infra/asaas.js"),
  default: { request: jest.fn() },
}));

const QR_CODE = {
  success: true,
  encodedImage: "iVBORw0KGgo=",
  payload: "00020101021226820014br.gov.bcb.pix",
  expirationDate: "2026-12-04 23:59:59",
};

let storeA;
let storeB;
let created;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  jest.resetAllMocks();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  storeA = await store.create({ slug: "loja-a", name: "Loja A" });
  storeB = await store.create({ slug: "loja-b", name: "Loja B" });
  created = await createOrder(storeA.id);
});

async function createOrder(storeId) {
  const category = await menu.createCategory(storeId, { name: "Batatas" });
  const batata = await menu.createProduct(storeId, {
    categoryId: category.id,
    name: "Batata simples",
    priceCents: 1950,
  });
  return order.create(storeId, {
    customerName: "Maria",
    customerPhone: "62999998888",
    customerCpf: "529.982.247-25",
    fulfillment: "pickup",
    items: [{ productId: batata.id, selection: {}, quantity: 1 }],
  });
}

function fakeAsaas({ customers = [] } = {}) {
  asaas.request.mockImplementation(async ({ method = "GET", path }) => {
    if (method === "GET" && path === "/customers") {
      return { object: "list", data: customers };
    }
    if (method === "POST" && path === "/customers") return { id: "cus_novo" };
    if (method === "POST" && path === "/payments") return { id: "pay_123" };
    if (method === "GET" && path === "/payments/pay_123/pixQrCode") {
      return QR_CODE;
    }
    throw new Error(`Chamada inesperada: ${method} ${path}`);
  });
}

function calls(method, path) {
  return asaas.request.mock.calls
    .map(([options]) => options)
    .filter((options) => (options.method ?? "GET") === method)
    .filter((options) => options.path === path);
}

async function savedPaymentId(orderId) {
  const result = await database.query({
    text: "SELECT asaas_payment_id FROM orders WHERE id = $1;",
    values: [orderId],
  });
  return result.rows[0].asaas_payment_id;
}

describe("payment.createPix", () => {
  test("creates the PIX charge for the order total and returns the QR code", async () => {
    fakeAsaas();

    const pix = await payment.createPix(storeA.id, created.id);

    expect(pix).toEqual({
      payload: QR_CODE.payload,
      encoded_image: QR_CODE.encodedImage,
      expires_at: QR_CODE.expirationDate,
    });
    const [charge] = calls("POST", "/payments");
    expect(charge.body).toEqual({
      customer: "cus_novo",
      billingType: "PIX",
      value: 19.5,
      dueDate: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
      description: "Pedido nº 1 - Loja A",
      externalReference: created.id,
    });
    expect(await savedPaymentId(created.id)).toBe("pay_123");
  });

  test("creates the Asaas customer with only name and CPF, without notifications", async () => {
    fakeAsaas();

    await payment.createPix(storeA.id, created.id);

    expect(calls("GET", "/customers")[0].query).toEqual({
      cpfCnpj: "52998224725",
    });
    expect(calls("POST", "/customers")[0].body).toEqual({
      name: "Maria",
      cpfCnpj: "52998224725",
      notificationDisabled: true,
    });
  });

  test("reuses the Asaas customer that already has this CPF", async () => {
    fakeAsaas({ customers: [{ id: "cus_antigo" }] });

    await payment.createPix(storeA.id, created.id);

    expect(calls("POST", "/customers")).toHaveLength(0);
    expect(calls("POST", "/payments")[0].body.customer).toBe("cus_antigo");
  });

  test("reuses the charge when called again for the same order", async () => {
    fakeAsaas();

    await payment.createPix(storeA.id, created.id);
    const again = await payment.createPix(storeA.id, created.id);

    expect(calls("POST", "/payments")).toHaveLength(1);
    expect(again.payload).toBe(QR_CODE.payload);
  });

  test("creates a single charge when two calls race", async () => {
    fakeAsaas();

    await Promise.all([
      payment.createPix(storeA.id, created.id),
      payment.createPix(storeA.id, created.id),
    ]);

    expect(calls("POST", "/payments")).toHaveLength(1);
  });

  test("keeps no charge when Asaas refuses it, so the next try starts over", async () => {
    fakeAsaas();
    asaas.request.mockImplementationOnce(async () => {
      throw new Error("Asaas fora do ar");
    });

    await expect(payment.createPix(storeA.id, created.id)).rejects.toThrow(
      "Asaas fora do ar",
    );
    expect(await savedPaymentId(created.id)).toBeNull();
  });

  describe("rejects", () => {
    test("an order from another store", async () => {
      const error = await payment
        .createPix(storeB.id, created.id)
        .catch((caught) => caught);

      expect(error).toBeInstanceOf(NotFoundError);
      expect(error.message).toBe("Pedido não encontrado.");
      expect(asaas.request).not.toHaveBeenCalled();
    });

    test("an id that is not a uuid", async () => {
      const error = await payment
        .createPix(storeA.id, "nao-e-uuid")
        .catch((caught) => caught);

      expect(error).toBeInstanceOf(NotFoundError);
    });

    test("an order that is no longer waiting for payment", async () => {
      await database.query({
        text: "UPDATE orders SET status = 'paid' WHERE id = $1;",
        values: [created.id],
      });

      const error = await payment
        .createPix(storeA.id, created.id)
        .catch((caught) => caught);

      expect(error).toBeInstanceOf(ValidationError);
      expect(error.message).toBe("Este pedido não está aguardando pagamento.");
      expect(asaas.request).not.toHaveBeenCalled();
    });
  });
});
