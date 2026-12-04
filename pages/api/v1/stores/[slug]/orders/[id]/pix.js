import { AsaasError } from "infra/asaas.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import payment from "models/payment.js";
import store from "models/store.js";

const PIX_ERROR = "Não foi possível gerar o PIX agora. Tente de novo.";

// POST porque a primeira chamada cria a cobrança; as seguintes devolvem a mesma.
export default async function orderPix(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Método não permitido." });
  }

  response.setHeader("Cache-Control", "no-store");

  if (process.env.ORDERING_ENABLED !== "true") {
    return response.status(404).json({ error: "Página não encontrada." });
  }

  try {
    const { id: storeId } = await store.findOneBySlug(request.query.slug);
    const pix = await payment.createPix(storeId, request.query.id);

    return response.status(200).json(pix);
  } catch (error) {
    if (error instanceof ValidationError || error instanceof NotFoundError) {
      return response.status(error.statusCode).json({ error: error.message });
    }
    console.error("Falha ao gerar o PIX:", error.message);
    const statusCode = error instanceof AsaasError ? 502 : 500;
    return response.status(statusCode).json({ error: PIX_ERROR });
  }
}
