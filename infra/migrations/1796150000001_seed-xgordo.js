export const up = (pgm) => {
  pgm.sql("INSERT INTO stores (slug, name) VALUES ('xgordo', 'XGordo');");
};

export const down = (pgm) => {
  pgm.sql("DELETE FROM stores WHERE slug = 'xgordo';");
};
