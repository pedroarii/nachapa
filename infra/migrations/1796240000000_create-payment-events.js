// Cada aviso do Asaas fica registrado uma vez só: o id do evento é único, então
// um aviso reenviado não marca o pedido duas vezes. Avisos de cobranças que não
// são de nenhum pedido também ficam guardados, sem loja nem pedido.
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders
      ADD COLUMN paid_at timestamptz;

    CREATE TABLE payment_events (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      asaas_event_id varchar(100) NOT NULL UNIQUE,
      event varchar(60) NOT NULL,
      asaas_payment_id varchar(40) NOT NULL,
      store_id uuid REFERENCES stores (id) ON DELETE CASCADE,
      order_id uuid REFERENCES orders (id) ON DELETE SET NULL,
      received_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX payment_events_store_order_idx
      ON payment_events (store_id, order_id);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE payment_events;
    ALTER TABLE orders DROP COLUMN paid_at;
  `);
};
