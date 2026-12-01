import database from "infra/database.js";
import { NotFoundError, ValidationError } from "infra/errors.js";

const SLUG_PATTERN = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const UNIQUE_VIOLATION = "23505";

async function create({ slug, name }) {
  const normalizedName = typeof name === "string" ? name.trim() : "";

  if (typeof slug !== "string" || !SLUG_PATTERN.test(slug)) {
    throw new ValidationError(
      "O slug deve ter até 63 letras minúsculas, números ou hífens, sem hífen no início ou no fim.",
    );
  }

  if (normalizedName.length === 0 || normalizedName.length > 120) {
    throw new ValidationError("O nome deve ter entre 1 e 120 caracteres.");
  }

  try {
    const result = await database.query({
      text: "INSERT INTO stores (slug, name) VALUES ($1, $2) RETURNING *;",
      values: [slug, normalizedName],
    });
    return result.rows[0];
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) {
      throw new ValidationError("Esse slug já está em uso por outra loja.");
    }
    throw error;
  }
}

async function findOneBySlug(slug) {
  const result = await database.query({
    text: "SELECT * FROM stores WHERE slug = $1 LIMIT 1;",
    values: [slug],
  });

  if (result.rowCount === 0) {
    throw new NotFoundError("Loja não encontrada.");
  }

  return result.rows[0];
}

const store = {
  create,
  findOneBySlug,
};

export default store;
