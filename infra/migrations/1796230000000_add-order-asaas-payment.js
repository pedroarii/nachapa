// A cobrança PIX do pedido no Asaas. Um pedido tem no máximo uma cobrança:
// pedir o PIX de novo reaproveita a mesma.
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders
      ADD COLUMN asaas_payment_id varchar(40) UNIQUE;
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders DROP COLUMN asaas_payment_id;
  `);
};
