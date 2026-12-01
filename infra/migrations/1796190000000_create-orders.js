// Pedido guarda uma cópia de nomes e preços do momento da compra: o cardápio
// pode mudar depois sem alterar o que o cliente pagou. As chaves compostas
// (id, store_id) impedem ligar itens a pedidos ou produtos de outra loja.
export const up = (pgm) => {
  pgm.sql(`
    ALTER TABLE stores
      ADD COLUMN order_counter integer NOT NULL DEFAULT 0
        CHECK (order_counter >= 0);

    CREATE TABLE orders (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
      number integer NOT NULL CHECK (number > 0),
      status varchar(20) NOT NULL DEFAULT 'pending_payment'
        CHECK (status IN ('pending_payment', 'paid', 'preparing', 'ready',
                          'out_for_delivery', 'completed', 'canceled')),
      fulfillment varchar(10) NOT NULL
        CHECK (fulfillment IN ('delivery', 'pickup')),
      customer_name varchar(120) NOT NULL
        CHECK (length(trim(customer_name)) > 0),
      customer_phone varchar(13) NOT NULL
        CHECK (customer_phone ~ '^[0-9]{10,13}$'),
      delivery_address text CHECK (length(delivery_address) <= 300),
      subtotal_cents integer NOT NULL CHECK (subtotal_cents >= 0),
      delivery_fee_cents integer NOT NULL DEFAULT 0
        CHECK (delivery_fee_cents >= 0),
      total_cents integer NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (id, store_id),
      UNIQUE (store_id, number),
      CHECK (total_cents = subtotal_cents + delivery_fee_cents),
      CHECK (fulfillment = 'pickup'
             OR length(trim(coalesce(delivery_address, ''))) > 0)
    );
    CREATE INDEX orders_store_created_idx ON orders (store_id, created_at DESC);
    CREATE INDEX orders_store_status_idx ON orders (store_id, status);

    CREATE TABLE order_items (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL,
      order_id uuid NOT NULL,
      product_id uuid,
      product_name varchar(120) NOT NULL,
      unit_price_cents integer NOT NULL CHECK (unit_price_cents >= 0),
      quantity integer NOT NULL CHECK (quantity BETWEEN 1 AND 20),
      total_cents integer NOT NULL,
      note varchar(140) NOT NULL DEFAULT '',
      position integer NOT NULL DEFAULT 0,
      UNIQUE (id, store_id),
      CHECK (total_cents = unit_price_cents * quantity),
      FOREIGN KEY (order_id, store_id)
        REFERENCES orders (id, store_id) ON DELETE CASCADE,
      FOREIGN KEY (product_id, store_id)
        REFERENCES products (id, store_id) ON DELETE SET NULL (product_id)
    );
    CREATE INDEX order_items_store_order_idx
      ON order_items (store_id, order_id, position);

    CREATE TABLE order_item_options (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      store_id uuid NOT NULL,
      order_item_id uuid NOT NULL,
      group_name varchar(120) NOT NULL,
      option_name varchar(120) NOT NULL,
      price_cents integer NOT NULL CHECK (price_cents >= 0),
      quantity integer NOT NULL CHECK (quantity >= 1),
      FOREIGN KEY (order_item_id, store_id)
        REFERENCES order_items (id, store_id) ON DELETE CASCADE
    );
    CREATE INDEX order_item_options_store_item_idx
      ON order_item_options (store_id, order_item_id);
  `);
};

export const down = (pgm) => {
  pgm.sql(`
    DROP TABLE order_item_options;
    DROP TABLE order_items;
    DROP TABLE orders;
    ALTER TABLE stores DROP COLUMN order_counter;
  `);
};
