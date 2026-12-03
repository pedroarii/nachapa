// Bairros e taxas enviados pelo dono da XGordo (Conjunto Riviera, Goiânia) em
// 2026-12-03. O nome normalizado é a chave de lib/neighborhood.js (sem o tipo
// do loteamento, números romanos em algarismos), escrita aqui por extenso para
// a migration não mudar se a função mudar.
const ZONES = [
  ["Conjunto Riviera", "riviera", "", 400],
  ["Aruanã 1", "aruana 1", "", 400],
  ["Aruanã 2", "aruana 2", "", 400],
  ["Aruanã 3", "aruana 3", "", 400],
  ["Sonho Verde", "sonho verde", "", 400],
  ["Residencial Olinda", "olinda", "", 400],
  ["Jardim Brasil", "brasil", "", 400],
  ["Água Branca", "agua branca", "", 400],
  ["Parque Santa Maria", "santa maria", "", 400],
  ["Park Lozandes", "lozandes", "", 400],
  ["Vila Maria Luiza", "maria luiza", "", 500],
  ["Vale do Araguaia", "vale do araguaia", "", 500],
  ["Jardim Novo Mundo", "novo mundo", "até a quadra 90", 500],
  ["Jardim Novo Mundo", "novo mundo", "depois da quadra 90", 1000],
  ["Vila Galvão", "galvao", "", 700],
  ["Jardim Goiás", "goias", "", 1000],
  ["Vila Morais", "morais", "", 1000],
  ["Margarida Procópio", "margarida procopio", "", 1000],
  ["Nova Morada", "nova morada", "", 1000],
];

function quote(value) {
  return `'${value.replaceAll("'", "''")}'`;
}

export const up = (pgm) => {
  const values = ZONES.map(
    ([name, key, detail, feeCents]) =>
      `(${quote(name)}, ${quote(key)}, ${quote(detail)}, ${feeCents})`,
  ).join(",\n      ");

  pgm.sql(`
    INSERT INTO delivery_zones
      (store_id, name, normalized_name, detail, city, normalized_city, state, fee_cents)
    SELECT stores.id, zone.name, zone.key, zone.detail, 'Goiânia', 'goiania', 'GO', zone.fee
    FROM stores, (VALUES
      ${values}
    ) AS zone (name, key, detail, fee)
    WHERE stores.slug = 'xgordo';
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DELETE FROM delivery_zones
    WHERE store_id = (SELECT id FROM stores WHERE slug = 'xgordo');
  `);
};
