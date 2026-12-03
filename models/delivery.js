import database from "infra/database.js";
import { ValidationError } from "infra/errors.js";
import { neighborhoodKey, normalizeNeighborhood } from "lib/neighborhood.js";

const UNIQUE_VIOLATION = "23505";
const MAX_FEE_CENTS = 100000;
const MAX_DETAIL_LENGTH = 60;
const COLUMNS = "id, name, detail, city, state, fee_cents, is_active";

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function validateZone({ name, detail, city, state, feeCents }) {
  const zone = {
    name: text(name),
    detail: text(detail),
    city: text(city),
    state: text(state).toUpperCase(),
    feeCents,
  };

  if (!zone.name || zone.name.length > 120) {
    throw new ValidationError("Informe o nome do bairro.");
  }
  if (zone.detail.length > MAX_DETAIL_LENGTH) {
    throw new ValidationError("O detalhe do bairro tem no máximo 60 letras.");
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
               (store_id, name, normalized_name, detail, city, normalized_city,
                state, fee_cents)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING ${COLUMNS};`,
      values: [
        storeId,
        zone.name,
        neighborhoodKey(zone.name),
        zone.detail,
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

// Devolve todas as partes do bairro (normalmente uma só), da mais barata para a
// mais cara; quando houver mais de uma, o cliente escolhe pelo detalhe.
async function findZones(storeId, { neighborhood, city }) {
  const key = neighborhoodKey(neighborhood);
  const normalizedCity = normalizeNeighborhood(city);
  if (!key || !normalizedCity) return [];

  const result = await database.query({
    text: `SELECT ${COLUMNS} FROM delivery_zones
           WHERE store_id = $1 AND normalized_city = $2
             AND normalized_name = $3 AND is_active
           ORDER BY fee_cents, detail;`,
    values: [storeId, normalizedCity, key],
  });
  return result.rows;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Bairro escolhido no checkout: só vale se for desta loja e estiver ativo.
async function findActiveZone(storeId, zoneId) {
  if (typeof zoneId !== "string" || !UUID_PATTERN.test(zoneId)) return null;

  const result = await database.query({
    text: `SELECT ${COLUMNS} FROM delivery_zones
           WHERE store_id = $1 AND id = $2 AND is_active;`,
    values: [storeId, zoneId],
  });
  return result.rows[0] ?? null;
}

async function listZones(storeId) {
  const result = await database.query({
    text: `SELECT ${COLUMNS} FROM delivery_zones
           WHERE store_id = $1 AND is_active ORDER BY name, fee_cents, detail;`,
    values: [storeId],
  });
  return result.rows;
}

const delivery = {
  createZone,
  findActiveZone,
  findZones,
  listZones,
};

export default delivery;
