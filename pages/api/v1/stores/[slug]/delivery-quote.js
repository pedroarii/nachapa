import cep from "infra/cep.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import delivery from "models/delivery.js";
import store from "models/store.js";

// O endereço de um CEP quase nunca muda; a taxa pode mudar, então o cache é curto.
const CACHE_CONTROL = "public, s-maxage=300, stale-while-revalidate=3600";

export default async function deliveryQuote(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido." });
  }

  try {
    const { id, delivery_min_order_cents } = await store.findOneBySlug(
      request.query.slug,
    );
    const address = await cep.lookup(request.query.cep);
    const matches = await delivery.findZones(id, address);
    // Os Correios às vezes escrevem o bairro de outro jeito. Em vez de recusar
    // a entrega, o cliente escolhe o bairro dele na lista da loja.
    const matched = matches.length > 0;
    const zones = matched ? matches : await delivery.listZones(id);

    response.setHeader("Cache-Control", CACHE_CONTROL);
    return response.status(200).json({
      address,
      matched,
      zones: zones.map(({ id, name, detail, fee_cents }) => ({
        id,
        name,
        detail,
        fee_cents,
      })),
      min_order_cents: delivery_min_order_cents,
    });
  } catch (error) {
    if (error instanceof ValidationError || error instanceof NotFoundError) {
      return response.status(error.statusCode).json({ error: error.message });
    }
    console.error("Falha ao calcular a entrega:", error);
    response.setHeader("Cache-Control", "no-store");
    return response.status(503).json({
      error: "Não foi possível consultar o CEP agora. Tente de novo.",
    });
  }
}
