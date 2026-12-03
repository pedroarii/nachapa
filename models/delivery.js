import database from "infra/database.js";
import { ValidationError } from "infra/errors.js";
import { normalizeNeighborhood } from "lib/neighborhood.js";

const UNIQUE_VIOLATION = "23505";
const MAX_FEE_CENTS = 100000;
const COLUMNS = "id, name, city, state, fee_cents, is_active";

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateZone({ name, city, state, feeCents }) {
  const zone = {
    name: text(name),
    city: text(city),
    state: text(state).toUpperCase(),
    feeCents,
  };

  if (!zone.name || zone.name.length > 120) {
    throw new ValidationError("Informe o nome do bairro.");
  }
  if (!zone.city || zone.city.length > 120) {
    throw new ValidationError("Informe a cidade.");
  }
  if (!/^[A-Z]{2}$/.test(zone.state)) {
    throw new ValidationError("Informe a UF com 2 letras.");
  }
  if (!Number.isInteger(feeCents) || feeCents < 0 || feeCents > MAX_FEE_CENTS) {
    throw new ValidationError(
      "A taxa de entrega deve ser um valor em centavos de 0 a R$ 1.000,00.",
    );
  }
  return zone;
}

async function createZone(storeId, input) {
  const zone = validateZone(input);

  try {
    const result = await database.query({
      text: `INSERT INTO delivery_zones
               (store_id, name, normalized_name, city, normalized_city, state, fee_cents)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING ${COLUMNS};`,
      values: [
        storeId,
        zone.name,
        normalizeNeighborhood(zone.name),
        zone.city,
        normalizeNeighborhood(zone.city),
        zone.state,
        zone.feeCents,
      ],
    });
    return result.rows[0];
  } catch (error) {
    if (error.code === UNIQUE_VIOLATION) {
      throw new ValidationError("Esse bairro já está na área de entrega.");
    }
    throw error;
  }
}

async function findZone(storeId, { neighborhood, city }) {
  const normalizedName = normalizeNeighborhood(neighborhood);
  const normalizedCity = normalizeNeighborhood(city);
  if (!normalizedName || !normalizedCity) return null;

  const result = await database.query({
    text: `SELECT ${COLUMNS} FROM delivery_zones
           WHERE store_id = $1 AND normalized_city = $2
             AND normalized_name = $3 AND is_active
           LIMIT 1;`,
    values: [storeId, normalizedCity, normalizedName],
  });
  return result.rows[0] ?? null;
}

async function listZones(storeId) {
  const result = await database.query({
    text: `SELECT ${COLUMNS} FROM delivery_zones
           WHERE store_id = $1 AND is_active ORDER BY name;`,
    values: [storeId],
  });
  return result.rows;
}

const delivery = {
  createZone,
  findZone,
  listZones,
};

export default delivery;
