// Dados do checkout: CPF (o Asaas exige para o PIX) e o bairro de entrega
// escolhido. O nome do bairro é copiado para o pedido, como os preços dos itens:
// se a loja mudar ou desativar o bairro, o pedido continua mostrando o original.
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders
      ADD COLUMN customer_cpf char(11) CHECK (customer_cpf ~ '^[0-9]{11}$'),
      ADD COLUMN delivery_cep char(8) CHECK (delivery_cep ~ '^[0-9]{8}$'),
      ADD COLUMN delivery_zone_id uuid
        REFERENCES delivery_zones (id) ON DELETE SET NULL,
      ADD COLUMN delivery_zone_name varchar(200);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    ALTER TABLE orders
      DROP COLUMN delivery_zone_name,
      DROP COLUMN delivery_zone_id,
      DROP COLUMN delivery_cep,
      DROP COLUMN customer_cpf;
  `);
};
