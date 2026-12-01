// Cardápio da XGordo conforme docs/xgordo.md (respostas do dono em 01/12/2026).
// Preços em centavos. Fotos em public/stores/xgordo.

const IMG = "/stores/xgordo";

const GROUPS = {
  carne: {
    name: "Escolha a carne",
    options: [
      ["Hambúrguer", 0],
      ["Frango", 100],
      ["Filé mignon", 600],
    ],
  },
  cortesia: {
    name: "Cortesia",
    options: [
      ["Abacaxi (fatia)", 0],
      ["Cebola frita", 0],
    ],
  },
  combo: {
    name: "Combo",
    allowRepeat: true,
    options: [
      ["Combo com Guaraná lata + batata 250g", 1600],
      ["Combo com Coca-Cola lata + batata 250g", 1600],
      ["Combo com Coca-Cola Zero lata + batata 250g", 1600],
    ],
  },
  adicionais: {
    name: "Adicionais",
    allowRepeat: true,
    options: [
      ["Bacon", 600],
      ["Hambúrguer", 600],
      ["Frango", 700],
      ["Filé mignon", 1200],
      ["Mussarela", 500],
      ["Catupiry", 500],
      ["Cheddar", 500],
      ["Ovo", 500],
      ["Presunto", 500],
    ],
  },
  saborSuco: {
    name: "Sabor do suco",
    options: [
      ["Morango", 0],
      ["Cupuaçu", 0],
      ["Maracujá", 200],
    ],
  },
  saborCreme: {
    name: "Sabor do creme",
    options: [
      ["Morango", 0],
      ["Cupuaçu", 0],
      ["Maracujá", 100],
    ],
  },
  refriLata: {
    name: "Refrigerante lata",
    options: [
      ["Coca-Cola", 0],
      ["Coca-Cola Zero", 0],
      ["Guaraná", 0],
    ],
  },
  refri2l: {
    name: "Refrigerante 2L",
    options: [
      ["Coca-Cola", 0],
      ["Coca-Cola Zero", 0],
    ],
  },
  coca1l: {
    name: "Coca-Cola 1L",
    options: [
      ["Original", 0],
      ["Zero", 0],
    ],
  },
  agua: {
    name: "Água",
    options: [
      ["Sem gás", 0],
      ["Com gás", 100],
    ],
  },
  delValle: {
    name: "Suco Del Valle lata",
    options: [
      ["Goiaba", 0],
      ["Uva", 0],
    ],
  },
};

const required = (group) => ({ group, min: 1, max: 1 });
const CORTESIA = { group: "cortesia", min: 0, max: 2 };
const COMBO = { group: "combo", min: 0, max: 1 };
const ADICIONAIS = { group: "adicionais", min: 0, max: 10 };
const TRADICIONAL = [required("carne"), CORTESIA, COMBO, ADICIONAIS];
const SANDUICHE = [CORTESIA, COMBO, ADICIONAIS];

const CATEGORIES = [
  {
    name: "Sanduíches tradicionais",
    products: [
      [
        "X-Salada",
        1900,
        "Carne suculenta, salada fresquinha, batata palha e milho no pão macio.",
        "x-salada",
        TRADICIONAL,
      ],
      [
        "X-Salada Especial",
        2000,
        "Carne suculenta, ovo, salada fresquinha, batata palha e milho no pão macio.",
        "x-salada",
        TRADICIONAL,
      ],
      [
        "X-Bacon",
        2200,
        "Carne suculenta, mussarela derretida, bacon crocante, salada, batata palha e milho no pão macio.",
        "x-bacon",
        TRADICIONAL,
      ],
      [
        "X-Bacon Especial",
        2400,
        "Carne suculenta, mussarela derretida, bacon no capricho, ovo, salada, batata palha e milho no pão macio.",
        "x-bacon-especial",
        TRADICIONAL,
      ],
      [
        "X-Americano",
        2200,
        "Carne suculenta, mussarela derretida, ovo, presunto, salada, batata palha e milho no pão macio.",
        "x-americano",
        TRADICIONAL,
      ],
      [
        "X-Tudo",
        2800,
        "Carne suculenta, mussarela, ovo, bacon crocante, salsicha, presunto, salada, batata palha e milho no pão macio. O clássico que resolve a fome.",
        "x-tudo",
        TRADICIONAL,
      ],
      [
        "X-Gordo",
        4000,
        "2 carnes, 2 mussarelas, 2 ovos, 2 presuntos, 2 salsichas, bacon crocante, salada, batata palha e milho. Pra quem come de verdade.",
        "x-gordo",
        [required("carne"), CORTESIA, { ...COMBO, max: 4 }, ADICIONAIS],
      ],
    ],
  },
  {
    name: "Sanduíches gourmet (GG)",
    products: [
      [
        "GG Kids",
        1600,
        "Pão gourmet, hambúrguer 100g, cheddar, salada, maionese e barbecue.",
        "gg-kids",
        SANDUICHE,
      ],
      [
        "GG Bacon",
        2000,
        "Pão gourmet, hambúrguer 100g, cheddar, bacon, salada, maionese e barbecue.",
        "gg-bacon",
        SANDUICHE,
      ],
      [
        "GG Frango",
        2000,
        "Pão gourmet, frango, mussarela, ovo, salada, maionese e barbecue.",
        "gg-frango",
        SANDUICHE,
      ],
      [
        "GG Duplo",
        2200,
        "Pão gourmet, 2 hambúrgueres de 100g, cheddar em dobro, salada, maionese e barbecue.",
        "gg-duplo",
        SANDUICHE,
      ],
      [
        "GG Supremo",
        2500,
        "Pão gourmet, hambúrguer 100g, cheddar, bacon, ovo, salada, maionese e barbecue.",
        "gg-supremo",
        SANDUICHE,
      ],
    ],
  },
  {
    name: "Outros sanduíches",
    products: [
      [
        "X-Vegetariano",
        1800,
        "Ovo em dobro, mussarela em dobro, salada, batata palha e milho no pão macio.",
        "x-vegetariano",
        SANDUICHE,
      ],
      [
        "X-Bauru",
        1400,
        "Presunto em dobro, mussarela em dobro, tomate, batata palha e milho no pão macio.",
        "x-bauru",
        SANDUICHE,
      ],
    ],
  },
  {
    name: "Batatas",
    products: [
      [
        "Batata simples",
        1500,
        "Batatas douradas, crocantes por fora e macias por dentro.",
        "batata-simples",
      ],
      [
        "Batata especial",
        2500,
        "Batata frita coberta com cheddar, mussarela derretida e bacon crocante.",
        "batata-especial",
      ],
    ],
  },
  {
    name: "Bebidas",
    products: [
      ["Água", 400, "", "agua", [required("agua")]],
      [
        "Refrigerante lata 350ml",
        800,
        "",
        "refrigerante-lata",
        [required("refriLata")],
      ],
      ["Coca-Cola 600ml", 900, "", "coca-cola-600ml"],
      [
        "Coca-Cola 1L",
        1200,
        "Garrafa retornável. Só para retirada no balcão.",
        "coca-cola-1l",
        [required("coca1l")],
        { pickupOnly: true },
      ],
      ["Refrigerante 2L", 1600, "", "refrigerante-2l", [required("refri2l")]],
      ["Sukita 2L", 1200, "", null],
      ["Guaraná Antarctica 1L", 1200, "", null],
      ["Guaraná Mineiro 1,5L", 1200, "", null],
      [
        "Suco Del Valle lata 290ml",
        800,
        "",
        "suco-del-valle-lata",
        [required("delValle")],
      ],
      ["Suco de uva Del Valle 450ml", 500, "", "suco-uva-450ml"],
      ["Suco de uva Del Valle 1L", 1200, "", "suco-uva-1l"],
    ],
  },
  {
    name: "Sucos e cremes",
    products: [
      [
        "Suco 500ml",
        1000,
        "Copo de 500ml.",
        "suco-500ml",
        [required("saborSuco")],
      ],
      ["Creme", 1700, "Copo de 500ml.", "creme", [required("saborCreme")]],
    ],
  },
  {
    name: "Sobremesas",
    products: [
      ["Ninho com morango", 1500, "Copo de 500ml.", "ninho-com-morango"],
      [
        "Chocolate com morango",
        1500,
        "Copo de 500ml.",
        "chocolate-com-morango",
      ],
    ],
  },
  {
    name: "Molhos extras",
    products: [
      ["Molho verde", 200, "", "molhos"],
      ["Molho rosé apimentado", 200, "", "molhos"],
      ["Kit maionese e ketchup", 200, "", "molhos"],
      ["Maionese temperada", 100, "", "molhos"],
      ["Sachê de mostarda", 100, "", "molhos"],
      ["Sachê de barbecue", 100, "", "molhos"],
    ],
  },
];

// Dados fixos deste arquivo, mas escapados mesmo assim.
const text = (value) =>
  value === null ? "NULL" : `'${String(value).replaceAll("'", "''")}'`;

const STORE = "(SELECT id FROM stores WHERE slug = 'xgordo')";

function buildGroupsSql() {
  return Object.values(GROUPS).flatMap((group) => [
    `INSERT INTO option_groups (store_id, name, allow_repeat)
     VALUES (${STORE}, ${text(group.name)}, ${group.allowRepeat === true});`,
    ...group.options.map(
      ([name, priceCents], position) =>
        `INSERT INTO options (store_id, option_group_id, name, price_cents, position)
         SELECT ${STORE}, id, ${text(name)}, ${priceCents}, ${position}
           FROM option_groups WHERE store_id = ${STORE} AND name = ${text(group.name)};`,
    ),
  ]);
}

function buildProductSql(categoryName, product, position) {
  const [name, priceCents, description, image, links = [], extra = {}] =
    product;
  const imageUrl = image === null ? null : `${IMG}/${image}.webp`;

  return [
    `INSERT INTO products
       (store_id, category_id, name, description, price_cents, image_url, pickup_only, position)
     SELECT ${STORE}, id, ${text(name)}, ${text(description)}, ${priceCents},
            ${text(imageUrl)}, ${extra.pickupOnly === true}, ${position}
       FROM categories WHERE store_id = ${STORE} AND name = ${text(categoryName)};`,
    ...links.map(
      ({ group, min, max }, linkPosition) =>
        `INSERT INTO product_option_groups
           (store_id, product_id, option_group_id, min_select, max_select, position)
         SELECT ${STORE}, p.id, og.id, ${min}, ${max}, ${linkPosition}
           FROM products p, option_groups og
          WHERE p.store_id = ${STORE} AND p.name = ${text(name)}
            AND og.store_id = ${STORE} AND og.name = ${text(GROUPS[group].name)};`,
    ),
  ];
}

function buildCategoriesSql() {
  return CATEGORIES.flatMap((category, position) => [
    `INSERT INTO categories (store_id, name, position)
     VALUES (${STORE}, ${text(category.name)}, ${position});`,
    ...category.products.flatMap((product, productPosition) =>
      buildProductSql(category.name, product, productPosition),
    ),
  ]);
}

export const up = (pgm) => {
  pgm.sql(
    [
      `UPDATE stores SET name = 'X Gordo Express', updated_at = now() WHERE slug = 'xgordo';`,
      ...buildGroupsSql(),
      ...buildCategoriesSql(),
    ].join("\n"),
  );
};

export const down = (pgm) => {
  pgm.sql(`
    DELETE FROM categories WHERE store_id = ${STORE};
    DELETE FROM option_groups WHERE store_id = ${STORE};
    UPDATE stores SET name = 'XGordo', updated_at = now() WHERE slug = 'xgordo';
  `);
};
