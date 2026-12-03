// Alguns bairros têm mais de uma taxa ("Jardim Novo Mundo até a quadra 90" e
// "depois da quadra 90"). O CEP só diz o bairro, então o cliente escolhe a parte
// certa pelo detalhe. O nome normalizado passa a ser a chave sem o tipo do
// loteamento ("Conjunto Residencial Aruanã I" e "Aruanã 1" viram "aruana 1").
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE delivery_zones
      ADD COLUMN detail varchar(60) NOT NULL DEFAULT '',
      DROP CONSTRAINT delivery_zones_store_id_normalized_city_normalized_name_key,
      ADD CONSTRAINT delivery_zones_store_city_name_detail_key
        UNIQUE (store_id, normalized_city, normalized_name, detail);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE delivery_zones
      DROP CONSTRAINT delivery_zones_store_city_name_detail_key,
      DROP COLUMN detail,
      ADD CONSTRAINT delivery_zones_store_id_normalized_city_normalized_name_key
        UNIQUE (store_id, normalized_city, normalized_name);
  `);
};
