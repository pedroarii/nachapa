// Área de entrega por bairro: cada loja cadastra os bairros que atende e a taxa
// de cada um. Os nomes normalizados (sem acento, abreviações por extenso) são
// gerados no código e garantem que "St. Bueno" e "Setor Bueno" sejam o mesmo bairro.
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE stores
      ADD COLUMN delivery_min_order_cents integer NOT NULL DEFAULT 0
        CHECK (delivery_min_order_cents >= 0);

    CREATE TABLE delivery_zones (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
      name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
      normalized_name varchar(120) NOT NULL CHECK (length(normalized_name) > 0),
      city varchar(120) NOT NULL CHECK (length(trim(city)) > 0),
      normalized_city varchar(120) NOT NULL CHECK (length(normalized_city) > 0),
      state char(2) NOT NULL CHECK (state ~ '^[A-Z]{2}$'),
      fee_cents integer NOT NULL CHECK (fee_cents BETWEEN 0 AND 100000),
      is_active boolean NOT NULL DEFAULT true,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (store_id, normalized_city, normalized_name)
    );
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE delivery_zones;
    ALTER TABLE stores DROP COLUMN delivery_min_order_cents;
  `);
};
