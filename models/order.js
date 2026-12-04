import database from "infra/database.js";
import { NotFoundError, ValidationError } from "infra/errors.js";
import { indexProducts } from "lib/cart.js";
import { normalizeCpf } from "lib/cpf.js";
import { itemTotalCents, validateItem } from "lib/item.js";
import delivery from "models/delivery.js";
import menu from "models/menu.js";

const MAX_LINES = 30;
const PHONE_PATTERN = /^[0-9]{10,13}$/;
const FULFILLMENTS = ["pickup", "delivery"];
const CEP_PATTERN = /^\d{5}-?\d{3}$/;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateCustomer({
  customerName,
  customerPhone,
  customerCpf,
  fulfillment,
}) {
  const name = text(customerName);
  const phone = text(customerPhone).replace(/\D/g, "");
  const cpf = normalizeCpf(customerCpf);

  if (name.length === 0 || name.length > 120) {
    throw new ValidationError("Informe seu nome.");
  }
  if (!PHONE_PATTERN.test(phone)) {
    throw new ValidationError("Informe um telefone com DDD.");
  }
  if (!cpf) {
    throw new ValidationError("Informe um CPF válido.");
  }
  if (!FULFILLMENTS.includes(fulfillment)) {
    throw new ValidationError("Escolha entrega ou retirada.");
  }

  return { name, phone, cpf, fulfillment };
}

function validateAddress(input) {
  if (typeof input !== "object" || input === null) {
    throw new ValidationError("Informe o endereço de entrega.");
  }
  const cep = text(input.cep);
  const street = text(input.street);
  const number = text(input.number);
  const complement = text(input.complement);
  const neighborhood = text(input.neighborhood);

  if (!CEP_PATTERN.test(cep)) {
    throw new ValidationError("Informe um CEP com 8 números.");
  }
  if (!street || street.length > 120) {
    throw new ValidationError("Informe a rua.");
  }
  if (!number || number.length > 20) {
    throw new ValidationError("Informe o número da casa.");
  }
  if (complement.length > 80) {
    throw new ValidationError("O complemento tem no máximo 80 letras.");
  }
  if (neighborhood.length > 120) {
    throw new ValidationError("Informe o bairro.");
  }

  return {
    cep: cep.replace("-", ""),
    street,
    number,
    complement,
    neighborhood,
    zoneId: input.zoneId,
  };
}

function zoneLabel(zone) {
  return zone.detail ? `${zone.name} (${zone.detail})` : zone.name;
}

function formatAddress(address, zone) {
  const cep = `${address.cep.slice(0, 5)}-${address.cep.slice(5)}`;
  return [
    `${address.street}, ${address.number}`,
    address.complement,
    address.neighborhood || zone.name,
    `${zone.city}/${zone.state}`,
    `CEP ${cep}`,
  ]
    .filter(Boolean)
    .join(" - ");
}

// A taxa vem do bairro cadastrado pela loja, nunca do que o navegador mandou.
async function resolveDelivery(storeId, fulfillment, rawAddress) {
  if (fulfillment !== "delivery") {
    return {
      address: null,
      cep: null,
      zoneId: null,
      zoneName: null,
      feeCents: 0,
    };
  }

  const address = validateAddress(rawAddress);
  const zone = await delivery.findActiveZone(storeId, address.zoneId);
  if (!zone) throw new ValidationError("Escolha o bairro da entrega.");

  return {
    address: formatAddress(address, zone),
    cep: address.cep,
    zoneId: zone.id,
    zoneName: zoneLabel(zone),
    feeCents: zone.fee_cents,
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

async function insertOrder(client, storeId, customer, shipping, items) {
  const counter = await client.query({
    text: `UPDATE stores SET order_counter = order_counter + 1
           WHERE id = $1 RETURNING order_counter;`,
    values: [storeId],
  });
  const subtotal = items.reduce((sum, item) => sum + item.total_cents, 0);

  const result = await client.query({
    text: `INSERT INTO orders
             (store_id, number, fulfillment, customer_name, customer_phone,
              customer_cpf, delivery_address, delivery_cep, delivery_zone_id,
              delivery_zone_name, subtotal_cents, delivery_fee_cents, total_cents)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           RETURNING id, number, status, fulfillment, customer_name,
                     customer_phone, customer_cpf, delivery_address,
                     delivery_cep, delivery_zone_name, subtotal_cents,
                     delivery_fee_cents, total_cents, created_at;`,
    values: [
      storeId,
      counter.rows[0].order_counter,
      customer.fulfillment,
      customer.name,
      customer.phone,
      customer.cpf,
      shipping.address,
      shipping.cep,
      shipping.zoneId,
      shipping.zoneName,
      subtotal,
      shipping.feeCents,
      subtotal + shipping.feeCents,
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

  const shipping = await resolveDelivery(
    storeId,
    customer.fulfillment,
    input.deliveryAddress,
  );
  const productsById = indexProducts(await menu.getMenu(storeId));
  const items = lines.map((line) =>
    buildItem(line, productsById, customer.fulfillment),
  );

  return database.transaction(async (client) => {
    const created = await insertOrder(
      client,
      storeId,
      customer,
      shipping,
      items,
    );
    for (const [position, item] of items.entries()) {
      await insertItem(client, storeId, created.id, item, position);
    }
    return { ...created, items };
  });
}

// Só o que a tela de confirmação precisa para saber se o pagamento caiu: nada
// de nome, telefone, CPF ou endereço.
async function findStatus(storeId, orderId) {
  if (typeof orderId !== "string" || !UUID_PATTERN.test(orderId)) {
    throw new NotFoundError("Pedido não encontrado.");
  }
  const result = await database.query({
    text: `SELECT id, number, status FROM orders
            WHERE id = $1 AND store_id = $2;`,
    values: [orderId, storeId],
  });
  if (result.rowCount === 0) throw new NotFoundError("Pedido não encontrado.");
  return result.rows[0];
}

const order = {
  create,
  findStatus,
};

export default order;
