import { timingSafeEqual } from "node:crypto";
import payment from "models/payment.js";

// Compara em tempo constante para não dar pistas do token pelo tempo de resposta.
function isSameToken(received, expected) {
  if (typeof received !== "string") return false;
  const a = Buffer.from(received);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

// Avisos do Asaas. Responde 200 assim que o evento está salvo; qualquer outra
// resposta faz o Asaas reenviar e, depois de várias falhas, pausar a fila.
export default async function asaasWebhook(request, response) {
  if (request.method !== "POST") {
    response.setHeader("Allow", "POST");
    return response.status(405).json({ error: "Método não permitido." });
  }

  const expected = process.env.ASAAS_WEBHOOK_TOKEN;
  if (!expected) {
    console.error("ASAAS_WEBHOOK_TOKEN não está configurada.");
    return response.status(503).json({ error: "Serviço indisponível." });
  }
  if (!isSameToken(request.headers["asaas-access-token"], expected)) {
    return response.status(401).json({ error: "Não autorizado." });
  }

  try {
    await payment.handleWebhook(request.body);
    return response.status(200).json({ received: true });
  } catch (error) {
    console.error("Falha ao processar o webhook do Asaas:", error.message);
    return response.status(500).json({ error: "Tente de novo." });
  }
}
