export const up = (pgm) => {
  pgm.createTable("migration_test", {
    id: "id",
  });
};

export const down = (pgm) => {
  pgm.dropTable("migration_test");
};
