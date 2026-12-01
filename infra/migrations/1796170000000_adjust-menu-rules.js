// Mínimo e máximo passam para a ligação produto ↔ grupo, porque o mesmo grupo
// tem limites diferentes por produto (ex.: Combo até 1, mas até 4 no X-Gordo).
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE product_option_groups
      ADD COLUMN min_select integer NOT NULL DEFAULT 0 CHECK (min_select >= 0),
      ADD COLUMN max_select integer NOT NULL DEFAULT 1 CHECK (max_select >= 1),
      ADD CONSTRAINT product_option_groups_select_range_check
        CHECK (min_select <= max_select);

    UPDATE product_option_groups pog
       SET min_select = og.min_select, max_select = og.max_select
      FROM option_groups og
     WHERE og.id = pog.option_group_id AND og.store_id = pog.store_id;

    ALTER TABLE option_groups
      DROP COLUMN min_select,
      DROP COLUMN max_select,
      ADD COLUMN allow_repeat boolean NOT NULL DEFAULT false;

    ALTER TABLE products
      ADD COLUMN image_url text CHECK (image_url ~ '^(/|https://)'),
      ADD COLUMN pickup_only boolean NOT NULL DEFAULT false;
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE products DROP COLUMN pickup_only, DROP COLUMN image_url;

    ALTER TABLE option_groups
      DROP COLUMN allow_repeat,
      ADD COLUMN min_select integer NOT NULL DEFAULT 0 CHECK (min_select >= 0),
      ADD COLUMN max_select integer NOT NULL DEFAULT 1 CHECK (max_select >= 1),
      ADD CHECK (min_select <= max_select);

    ALTER TABLE product_option_groups
      DROP COLUMN min_select, DROP COLUMN max_select;
  `);
};
