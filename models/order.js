import database from "infra/database.js";
import { ValidationError } from "infra/errors.js";
import { indexProducts } from "lib/cart.js";
import { itemTotalCents, validateItem } from "lib/item.js";
import menu from "models/menu.js";

const MAX_LINES = 30;
const PHONE_PATTERN = /^[0-9]{10,13}$/;
const FULFILLMENTS = ["pickup", "delivery"];
// Taxa fixa provisória até o dono definir a regra de entrega.
const DELIVERY_FEE_CENTS = 0;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateCustomer({
  customerName,
  customerPhone,
  fulfillment,
  deliveryAddress,
}) {
  const name = text(customerName);
  const phone = text(customerPhone).replace(/\D/g, "");
  const address = text(deliveryAddress);

  if (name.length === 0 || name.length > 120) {
    throw new ValidationError("Informe seu nome.");
  }
  if (!PHONE_PATTERN.test(phone)) {
    throw new ValidationError("Informe um telefone com DDD.");
  }
  if (!FULFILLMENTS.includes(fulfillment)) {
    throw new ValidationError("Escolha entrega ou retirada.");
  }
  if (fulfillment === "delivery" && (!address || address.length > 300)) {
    throw new ValidationError("Informe o endereço de entrega.");
  }

  return {
    name,
    phone,
    fulfillment,
    address: fulfillment === "delivery" ? address : null,
  };
}

function snapshotOptions(product, selection) {
  return product.option_groups.flatMap((group) =>
    group.options.flatMap((option) => {
      const quantity = selection[group.id]?.[option.id] ?? 0;
      if (quantity === 0) return [];
      return [
        {
          group_name: group.name,
          option_name: option.name,
          price_cents: option.price_cents,
          quantity,
        },
      ];
    }),
  );
}

// Preços e regras vêm sempre do cardápio no banco, nunca do que o navegador mandou.
function buildItem(line, productsById, fulfillment) {
  const product = productsById.get(line?.productId);
  if (!product) {
    throw new ValidationError(
      "Um item da sacola não está mais no cardápio. Atualize a página.",
    );
  }

  const item = {
    selection: line.selection,
    quantity: line.quantity,
    note: line.note ?? "",
  };
  const [error] = validateItem(product, item);
  if (error) throw new ValidationError(`${product.name}: ${error}`);

  if (fulfillment === "delivery" && product.pickup_only) {
    throw new ValidationError(
      `${product.name} é vendida só para retirada no balcão.`,
    );
  }

  const totalCents = itemTotalCents(product, item);
  return {
    product_id: product.id,
    product_name: product.name,
    unit_price_cents: totalCents / item.quantity,
    quantity: item.quantity,
    total_cents: totalCents,
    note: item.note.trim(),
    options: snapshotOptions(product, item.selection),
  };
}

async function insertOrder(client, storeId, customer, items) {
  const counter = await client.query({
    text: `UPDATE stores SET order_counter = order_counter + 1
           WHERE id = $1 RETURNING order_counter;`,
    values: [storeId],
  });
  const subtotal = items.reduce((sum, item) => sum + item.total_cents, 0);

  const result = await client.query({
    text: `INSERT INTO orders
             (store_id, number, fulfillment, customer_name, customer_phone,
              delivery_address, subtotal_cents, delivery_fee_cents, total_cents)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
           RETURNING id, number, status, fulfillment, customer_name,
                     customer_phone, delivery_address, subtotal_cents,
                     delivery_fee_cents, total_cents, created_at;`,
    values: [
      storeId,
      counter.rows[0].order_counter,
      customer.fulfillment,
      customer.name,
      customer.phone,
      customer.address,
      subtotal,
      DELIVERY_FEE_CENTS,
      subtotal + DELIVERY_FEE_CENTS,
    ],
  });
  return result.rows[0];
}

async function insertItem(client, storeId, orderId, item, position) {
  const result = await client.query({
    text: `INSERT INTO order_items
             (store_id, order_id, product_id, product_name, unit_price_cents,
              quantity, total_cents, note, position)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id;`,
    values: [
      storeId,
      orderId,
      item.product_id,
      item.product_name,
      item.unit_price_cents,
      item.quantity,
      item.total_cents,
      item.note,
      position,
    ],
  });

  for (const option of item.options) {
    await client.query({
      text: `INSERT INTO order_item_options
               (store_id, order_item_id, group_name, option_name, price_cents, quantity)
             VALUES ($1, $2, $3, $4, $5, $6);`,
      values: [
        storeId,
        result.rows[0].id,
        option.group_name,
        option.option_name,
        option.price_cents,
        option.quantity,
      ],
    });
  }
}

async function create(storeId, input) {
  const customer = validateCustomer(input);
  const lines = Array.isArray(input.items) ? input.items : [];

  if (lines.length === 0) throw new ValidationError("A sacola está vazia.");
  if (lines.length > MAX_LINES) {
    throw new ValidationError(
      `A sacola pode ter até ${MAX_LINES} itens diferentes.`,
    );
  }

  const productsById = indexProducts(await menu.getMenu(storeId));
  const items = lines.map((line) =>
    buildItem(line, productsById, customer.fulfillment),
  );

  return database.transaction(async (client) => {
    const created = await insertOrder(client, storeId, customer, items);
    for (const [position, item] of items.entries()) {
      await insertItem(client, storeId, created.id, item, position);
    }
    return { ...created, items };
  });
}

const order = {
  create,
};

export default order;
