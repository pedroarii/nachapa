import { findStaff } from "lib/staff.js";

// Rotas da API do painel: só quem está logado, e sempre na loja da sessão.
export function staffRoute(method, handler) {
  return async (request, response) => {
    if (request.method !== method) {
      response.setHeader("Allow", method);
      return response.status(405).json({ error: "Método não permitido." });
    }
    response.setHeader("Cache-Control", "private, no-store");

    if (process.env.ORDERING_ENABLED !== "true") {
      return response.status(404).json({ error: "Página não encontrada." });
    }
    const staff = await findStaff(request);
    if (!staff) {
      return response.status(401).json({ error: "Entre de novo no painel." });
    }
    return handler(request, response, staff);
  };
}
