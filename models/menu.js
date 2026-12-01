import database from "infra/database.js";
import { ValidationError } from "infra/errors.js";

const FOREIGN_KEY_VIOLATION = "23503";
const MAX_NAME_LENGTH = 120;

function validateName(name) {
  const normalized = typeof name === "string" ? name.trim() : "";

  if (normalized.length === 0 || normalized.length > MAX_NAME_LENGTH) {
    throw new ValidationError(
      `O nome deve ter entre 1 e ${MAX_NAME_LENGTH} caracteres.`,
    );
  }

  return normalized;
}

function validatePriceCents(priceCents) {
  if (!Number.isInteger(priceCents) || priceCents < 0) {
    throw new ValidationError(
      "O preço deve ser um número inteiro de centavos, maior ou igual a zero.",
    );
  }

  return priceCents;
}

// Imagens só do próprio site ("/...") ou de https, nunca de esquemas como javascript:.
function validateImageUrl(imageUrl) {
  if (imageUrl === null) {
    return null;
  }

  if (typeof imageUrl !== "string" || !/^(\/|https:\/\/)/.test(imageUrl)) {
    throw new ValidationError(
      'A imagem deve ser um caminho do site ("/...") ou um endereço https.',
    );
  }

  return imageUrl;
}

function validateSelectRange(minSelect, maxSelect) {
  const isValidRange =
    Number.isInteger(minSelect) &&
    Number.isInteger(maxSelect) &&
    minSelect >= 0 &&
    maxSelect >= 1 &&
    minSelect <= maxSelect;

  if (!isValidRange) {
    throw new ValidationError(
      "O mínimo deve ser 0 ou mais, o máximo 1 ou mais, e o mínimo não pode passar do máximo.",
    );
  }
}

async function insert(text, values) {
  try {
    const result = await database.query({ text, values });
    return result.rows[0];
  } catch (error) {
    if (error.code === FOREIGN_KEY_VIOLATION) {
      throw new ValidationError("O item relacionado não existe nesta loja.");
    }
    throw error;
  }
}

async function createCategory(storeId, { name, position = 0 }) {
  return insert(
    "INSERT INTO categories (store_id, name, position) VALUES ($1, $2, $3) RETURNING *;",
    [storeId, validateName(name), position],
  );
}

async function createProduct(
  storeId,
  {
    categoryId,
    name,
    description = "",
    priceCents,
    imageUrl = null,
    pickupOnly = false,
    position = 0,
  },
) {
  return insert(
    `INSERT INTO products
       (store_id, category_id, name, description, price_cents, image_url, pickup_only, position)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *;`,
    [
      storeId,
      categoryId,
      validateName(name),
      typeof description === "string" ? description.trim() : "",
      validatePriceCents(priceCents),
      validateImageUrl(imageUrl),
      pickupOnly === true,
      position,
    ],
  );
}

async function createOptionGroup(storeId, { name, allowRepeat = false }) {
  return insert(
    `INSERT INTO option_groups (store_id, name, allow_repeat)
     VALUES ($1, $2, $3) RETURNING *;`,
    [storeId, validateName(name), allowRepeat === true],
  );
}

async function createOption(
  storeId,
  { optionGroupId, name, priceCents = 0, position = 0 },
) {
  return insert(
    `INSERT INTO options (store_id, option_group_id, name, price_cents, position)
     VALUES ($1, $2, $3, $4, $5) RETURNING *;`,
    [
      storeId,
      optionGroupId,
      validateName(name),
      validatePriceCents(priceCents),
      position,
    ],
  );
}

async function attachOptionGroup(
  storeId,
  { productId, optionGroupId, minSelect = 0, maxSelect = 1, position = 0 },
) {
  validateSelectRange(minSelect, maxSelect);

  return insert(
    `INSERT INTO product_option_groups
       (store_id, product_id, option_group_id, min_select, max_select, position)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *;`,
    [storeId, productId, optionGroupId, minSelect, maxSelect, position],
  );
}

async function setProductAvailability(storeId, productId, isAvailable) {
  await database.query({
    text: `UPDATE products SET is_available = $3, updated_at = now()
           WHERE store_id = $1 AND id = $2;`,
    values: [storeId, productId, isAvailable],
  });
}

async function getMenu(storeId) {
  const [categories, products, productGroups, options] = await Promise.all([
    database.query({
      text: `SELECT id, name FROM categories
             WHERE store_id = $1 ORDER BY position, name;`,
      values: [storeId],
    }),
    database.query({
      text: `SELECT id, category_id, name, description, price_cents, image_url, pickup_only
             FROM products
             WHERE store_id = $1 AND is_available ORDER BY position, name;`,
      values: [storeId],
    }),
    database.query({
      text: `SELECT pog.product_id, pog.min_select, pog.max_select,
                    og.id, og.name, og.allow_repeat
             FROM product_option_groups pog
             JOIN option_groups og
               ON og.id = pog.option_group_id AND og.store_id = pog.store_id
             WHERE pog.store_id = $1 ORDER BY pog.position, og.name;`,
      values: [storeId],
    }),
    database.query({
      text: `SELECT id, option_group_id, name, price_cents FROM options
             WHERE store_id = $1 AND is_available ORDER BY position, name;`,
      values: [storeId],
    }),
  ]);

  const toOption = ({ id, name, price_cents }) => ({ id, name, price_cents });

  const toOptionGroup = ({
    id,
    name,
    min_select,
    max_select,
    allow_repeat,
  }) => ({
    id,
    name,
    min_select,
    max_select,
    allow_repeat,
    options: options.rows
      .filter((option) => option.option_group_id === id)
      .map(toOption),
  });

  const toProduct = ({
    id,
    name,
    description,
    price_cents,
    image_url,
    pickup_only,
  }) => ({
    id,
    name,
    description,
    price_cents,
    image_url,
    pickup_only,
    option_groups: productGroups.rows
      .filter((group) => group.product_id === id)
      .map(toOptionGroup),
  });

  return categories.rows.map(({ id, name }) => ({
    id,
    name,
    products: products.rows
      .filter((product) => product.category_id === id)
      .map(toProduct),
  }));
}

const menu = {
  createCategory,
  createProduct,
  createOptionGroup,
  createOption,
  attachOptionGroup,
  setProductAvailability,
  getMenu,
};

export default menu;
