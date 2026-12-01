// Toda tabela do cardápio leva store_id, e as chaves estrangeiras compostas
// (id, store_id) garantem no banco que nada aponta para dados de outra loja.
export const up = (pgm) => {
  pgm.sql(`
    CREATE TABLE categories (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
      name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
      position integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, store_id)
    );
    CREATE INDEX categories_store_position_idx ON categories (store_id, position);

    CREATE TABLE products (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL,
      category_id uuid NOT NULL,
      name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
      description text NOT NULL DEFAULT '',
      price_cents integer NOT NULL CHECK (price_cents >= 0),
      is_available boolean NOT NULL DEFAULT true,
      position integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, store_id),
      FOREIGN KEY (category_id, store_id)
        REFERENCES categories (id, store_id) ON DELETE CASCADE
    );
    CREATE INDEX products_store_category_position_idx
      ON products (store_id, category_id, position);

    CREATE TABLE option_groups (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
      name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
      min_select integer NOT NULL DEFAULT 0 CHECK (min_select >= 0),
      max_select integer NOT NULL CHECK (max_select >= 1),
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, store_id),
      CHECK (min_select <= max_select)
    );
    CREATE INDEX option_groups_store_idx ON option_groups (store_id);

    CREATE TABLE options (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL,
      option_group_id uuid NOT NULL,
      name varchar(120) NOT NULL CHECK (length(trim(name)) > 0),
      price_cents integer NOT NULL DEFAULT 0 CHECK (price_cents >= 0),
      is_available boolean NOT NULL DEFAULT true,
      position integer NOT NULL DEFAULT 0,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      FOREIGN KEY (option_group_id, store_id)
        REFERENCES option_groups (id, store_id) ON DELETE CASCADE
    );
    CREATE INDEX options_store_group_position_idx
      ON options (store_id, option_group_id, position);

    CREATE TABLE product_option_groups (
      store_id uuid NOT NULL,
      product_id uuid NOT NULL,
      option_group_id uuid NOT NULL,
      position integer NOT NULL DEFAULT 0,
      PRIMARY KEY (product_id, option_group_id),
      FOREIGN KEY (product_id, store_id)
        REFERENCES products (id, store_id) ON DELETE CASCADE,
      FOREIGN KEY (option_group_id, store_id)
        REFERENCES option_groups (id, store_id) ON DELETE CASCADE
    );
    CREATE INDEX product_option_groups_store_idx
      ON product_option_groups (store_id, product_id, position);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE product_option_groups;
    DROP TABLE options;
    DROP TABLE option_groups;
    DROP TABLE products;
    DROP TABLE categories;
  `);
};
