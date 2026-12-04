import asaas from "infra/asaas.js";
import database from "infra/database.js";
import { NotFoundError, ValidationError } from "infra/errors.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// O vencimento é o dia de hoje no horário da loja, não no do servidor (UTC).
function todayInBrazil() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
}

// Trava o pedido até o fim da transação: dois pedidos de PIX ao mesmo tempo
// (clique duplo, aba repetida) não criam duas cobranças.
async function lockOrder(client, storeId, orderId) {
  if (!UUID_PATTERN.test(orderId)) {
    throw new NotFoundError("Pedido não encontrado.");
  }
  const result = await client.query({
    text: `SELECT o.id, o.number, o.status, o.customer_name, o.customer_cpf,
                  o.total_cents, o.asaas_payment_id, s.name AS store_name
             FROM orders o JOIN stores s ON s.id = o.store_id
            WHERE o.id = $1 AND o.store_id = $2
              FOR UPDATE OF o;`,
    values: [orderId, storeId],
  });
  if (result.rowCount === 0) throw new NotFoundError("Pedido não encontrado.");

  const order = result.rows[0];
  if (order.status !== "pending_payment") {
    throw new ValidationError("Este pedido não está aguardando pagamento.");
  }
  return order;
}

// Só nome e CPF: é o mínimo que o Asaas pede para gerar o PIX.
async function findOrCreateCustomer(order) {
  const found = await asaas.request({
    path: "/customers",
    query: { cpfCnpj: order.customer_cpf },
  });
  if (found.data.length > 0) return found.data[0].id;

  const created = await asaas.request({
    method: "POST",
    path: "/customers",
    body: {
      name: order.customer_name,
      cpfCnpj: order.customer_cpf,
      notificationDisabled: true,
    },
  });
  return created.id;
}

async function createCharge(order) {
  const customer = await findOrCreateCustomer(order);
  const charge = await asaas.request({
    method: "POST",
    path: "/payments",
    body: {
      customer,
      billingType: "PIX",
      value: order.total_cents / 100,
      dueDate: todayInBrazil(),
      description: `Pedido nº ${order.number} - ${order.store_name}`,
      externalReference: order.id,
    },
  });
  return charge.id;
}

async function chargeIdFor(storeId, orderId) {
  return database.transaction(async (client) => {
    const order = await lockOrder(client, storeId, orderId);
    if (order.asaas_payment_id) return order.asaas_payment_id;

    const chargeId = await createCharge(order);
    await client.query({
      text: `UPDATE orders SET asaas_payment_id = $1, updated_at = now()
              WHERE id = $2;`,
      values: [chargeId, order.id],
    });
    return chargeId;
  });
}

async function createPix(storeId, orderId) {
  const chargeId = await chargeIdFor(storeId, orderId);
  const qrCode = await asaas.request({
    path: `/payments/${chargeId}/pixQrCode`,
  });

  return {
    payload: qrCode.payload,
    encoded_image: qrCode.encodedImage,
    expires_at: qrCode.expirationDate,
  };
}

// Só esses avisos querem dizer que o dinheiro entrou.
const PAID_EVENTS = new Set(["PAYMENT_CONFIRMED", "PAYMENT_RECEIVED"]);

function shortText(value, maxLength) {
  return typeof value === "string" &&
    value.length > 0 &&
    value.length <= maxLength
    ? value
    : null;
}

function parseEvent(body) {
  const eventId = shortText(body?.id, 100);
  const event = shortText(body?.event, 60);
  const paymentId = shortText(body?.payment?.id, 40);
  if (!eventId || !event || !paymentId) return null;

  return {
    eventId,
    event,
    paymentId,
    valueCents: Math.round(Number(body.payment.value) * 100),
    externalReference: body.payment.externalReference,
  };
}

async function lockOrderByCharge(client, paymentId) {
  const result = await client.query({
    text: `SELECT id, store_id, status, total_cents FROM orders
            WHERE asaas_payment_id = $1
              FOR UPDATE;`,
    values: [paymentId],
  });
  return result.rows[0] ?? null;
}

async function recordEvent(client, parsed, target) {
  const result = await client.query({
    text: `INSERT INTO payment_events
             (asaas_event_id, event, asaas_payment_id, store_id, order_id)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (asaas_event_id) DO NOTHING
           RETURNING id;`,
    values: [
      parsed.eventId,
      parsed.event,
      parsed.paymentId,
      target?.store_id ?? null,
      target?.id ?? null,
    ],
  });
  return result.rowCount > 0;
}

// Aviso do Asaas: guarda o evento e, se for o pagamento de um pedido que
// espera por ele, com o valor certo, marca o pedido como pago.
async function handleWebhook(body) {
  const parsed = parseEvent(body);
  if (!parsed) return { outcome: "ignored" };

  return database.transaction(async (client) => {
    const target = await lockOrderByCharge(client, parsed.paymentId);
    const isNew = await recordEvent(client, parsed, target);
    if (!isNew) return { outcome: "duplicate" };

    const isPayment = PAID_EVENTS.has(parsed.event);
    if (!target || !isPayment || target.status !== "pending_payment") {
      return { outcome: "ignored" };
    }
    if (
      parsed.externalReference !== target.id ||
      parsed.valueCents !== target.total_cents
    ) {
      console.warn("Pagamento não confere com o pedido:", parsed.paymentId);
      return { outcome: "mismatch" };
    }

    await client.query({
      text: `UPDATE orders
                SET status = 'paid', paid_at = now(), updated_at = now()
              WHERE id = $1;`,
      values: [target.id],
    });
    return { outcome: "paid" };
  });
}

const payment = {
  createPix,
  handleWebhook,
};

export default payment;
