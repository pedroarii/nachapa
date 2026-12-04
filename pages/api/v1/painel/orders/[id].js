import { NotFoundError, ValidationError } from "infra/errors.js";
import { staffRoute } from "lib/staff-api.js";
import kitchen from "models/kitchen.js";

export default staffRoute("PATCH", async (request, response, staff) => {
  try {
    const updated = await kitchen.advance(
      staff.store.id,
      request.query.id,
      request.body?.status,
    );
    return response.status(200).json(updated);
  } catch (error) {
    if (error instanceof ValidationError) {
      return response.status(409).json({ error: error.message });
    }
    if (error instanceof NotFoundError) {
      return response.status(404).json({ error: error.message });
    }
    console.error("Falha ao atualizar o pedido no painel:", error.message);
    return response
      .status(500)
      .json({ error: "Não foi possível atualizar o pedido." });
  }
});
