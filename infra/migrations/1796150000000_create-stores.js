export const up = (pgm) => {
  pgm.createTable("stores", {
    id: {
      type: "uuid",
      primaryKey: true,
      default: pgm.func("gen_random_uuid()"),
    },
    // Vira o subdomínio da loja, então segue as regras de um rótulo DNS.
    slug: {
      type: "varchar(63)",
      notNull: true,
      unique: true,
      check: "slug ~ '^[a-z0-9]([a-z0-9-]*[a-z0-9])?$'",
    },
    name: {
      type: "varchar(120)",
      notNull: true,
      check: "length(trim(name)) > 0",
    },
    status: {
      type: "varchar(20)",
      notNull: true,
      default: "active",
      check: "status IN ('active', 'inactive')",
    },
    created_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
    updated_at: {
      type: "timestamptz",
      notNull: true,
      default: pgm.func("now()"),
    },
  });
};

export const down = (pgm) => {
  pgm.dropTable("stores");
};
