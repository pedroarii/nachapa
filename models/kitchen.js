import database from "infra/database.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import { BOARD_STATUSES, nextStep } from "lib/board.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Um teto para a consulta; uma chapa não tem tantos pedidos abertos ao mesmo tempo.
const BOARD_LIMIT = 200;

// Pedidos que a cozinha tem que fazer, do pagamento mais antigo para o mais
// novo, já com os itens, as opções e as observações.
async function listBoard(storeId) {
  const result = await database.query({
    text: `
      SELECT o.id, o.number, o.status, o.fulfillment, o.customer_name,
             o.customer_phone, o.delivery_address, o.delivery_zone_name,
             o.total_cents, o.paid_at,
             COALESCE((
               SELECT json_agg(json_build_object(
                        'product_name', i.product_name,
                        'quantity', i.quantity,
                        'note', i.note,
                        'options', COALESCE((
                          SELECT json_agg(json_build_object(
                                   'group_name', op.group_name,
                                   'option_name', op.option_name,
                                   'quantity', op.quantity)
                                 ORDER BY op.group_name, op.option_name)
                            FROM order_item_options op
                           WHERE op.order_item_id = i.id
                             AND op.store_id = i.store_id), '[]'::json))
                      ORDER BY i.position)
                 FROM order_items i
                WHERE i.order_id = o.id AND i.store_id = o.store_id
             ), '[]'::json) AS items
        FROM orders o
       WHERE o.store_id = $1 AND o.status = ANY($2)
       ORDER BY COALESCE(o.paid_at, o.created_at), o.number
       LIMIT $3;`,
    values: [storeId, BOARD_STATUSES, BOARD_LIMIT],
  });
  return result.rows;
}

// Anda o pedido uma etapa. O pedido fica travado durante a troca: se duas
// pessoas clicarem juntas, só a primeira vale e a outra recebe o aviso.
async function advance(storeId, orderId, status) {
  if (typeof orderId !== "string" || !UUID_PATTERN.test(orderId)) {
    throw new NotFoundError("Pedido não encontrado.");
  }

  return database.transaction(async (client) => {
    const result = await client.query({
      text: `SELECT id, status, fulfillment FROM orders
              WHERE id = $1 AND store_id = $2
                FOR UPDATE;`,
      values: [orderId, storeId],
    });
    if (result.rowCount === 0) {
      throw new NotFoundError("Pedido não encontrado.");
    }
    if (nextStep(result.rows[0])?.status !== status) {
      throw new ValidationError(
        "Esse pedido já mudou de etapa. Atualize o painel.",
      );
    }

    const updated = await client.query({
      text: `UPDATE orders SET status = $1, updated_at = now()
              WHERE id = $2
          RETURNING id, status;`,
      values: [status, orderId],
    });
    return updated.rows[0];
  });
}

const kitchen = {
  listBoard,
  advance,
};

export default kitchen;
