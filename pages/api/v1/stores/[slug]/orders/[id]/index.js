import { NotFoundError } from "infra/errors.js";
import order from "models/order.js";
import store from "models/store.js";

// A confirmação consulta aqui, de tempos em tempos, se o pagamento já caiu.
export default async function orderStatus(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido." });
  }

  response.setHeader("Cache-Control", "no-store");

  if (process.env.ORDERING_ENABLED !== "true") {
    return response.status(404).json({ error: "Página não encontrada." });
  }

  try {
    const { id: storeId } = await store.findOneBySlug(request.query.slug);
    const found = await order.findStatus(storeId, request.query.id);

    return response.status(200).json(found);
  } catch (error) {
    if (error instanceof NotFoundError) {
      return response.status(404).json({ error: error.message });
    }
    console.error("Falha ao consultar o pedido:", error.message);
    return response
      .status(500)
      .json({ error: "Não foi possível consultar o pedido." });
  }
}
