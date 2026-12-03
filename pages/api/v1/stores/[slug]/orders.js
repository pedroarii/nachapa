import { NotFoundError, ValidationError } from "infra/errors.js";
import order from "models/order.js";
import store from "models/store.js";

// Só esses campos chegam ao model: preço, taxa e total são sempre calculados no servidor.
function pickInput(body) {
  return {
    customerName: body.customerName,
    customerPhone: body.customerPhone,
    customerCpf: body.customerCpf,
    fulfillment: body.fulfillment,
    deliveryAddress: body.deliveryAddress,
    items: body.items,
  };
}

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export default async function createOrder(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Método não permitido." });
  }

  response.setHeader("Cache-Control", "no-store");

  // Pedido só funciona onde o pagamento já pode ser testado (Preview/dev).
  if (process.env.ORDERING_ENABLED !== "true") {
    return response.status(404).json({ error: "Página não encontrada." });
  }
  if (!isPlainObject(request.body)) {
    return response.status(400).json({ error: "Pedido inválido." });
  }

  try {
    const { id: storeId } = await store.findOneBySlug(request.query.slug);
    const created = await order.create(storeId, pickInput(request.body));

    return response.status(201).json({
      id: created.id,
      number: created.number,
      status: created.status,
      fulfillment: created.fulfillment,
      delivery_zone_name: created.delivery_zone_name,
      subtotal_cents: created.subtotal_cents,
      delivery_fee_cents: created.delivery_fee_cents,
      total_cents: created.total_cents,
    });
  } catch (error) {
    if (error instanceof ValidationError || error instanceof NotFoundError) {
      return response.status(error.statusCode).json({ error: error.message });
    }
    // Sem o corpo do pedido no log: ele tem nome, telefone, CPF e endereço.
    console.error("Falha ao registrar o pedido:", error.message);
    return response.status(500).json({
      error: "Não foi possível registrar o pedido. Tente de novo.",
    });
  }
}
