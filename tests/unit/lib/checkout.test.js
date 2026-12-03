import {
  checkoutTotals,
  formatCep,
  formatPhone,
  isCompleteCep,
  orderPayload,
  pickupOnlyNames,
  validateCheckout,
  zoneChoice,
  zoneLabel,
} from "lib/checkout.js";

const riviera = {
  id: "z1",
  name: "Conjunto Riviera",
  detail: "",
  fee_cents: 400,
};
const novoMundo90 = {
  id: "z2",
  name: "Jardim Novo Mundo",
  detail: "até a quadra 90",
  fee_cents: 500,
};
const novoMundoDepois = {
  id: "z3",
  name: "Jardim Novo Mundo",
  detail: "depois da quadra 90",
  fee_cents: 1000,
};

const xSalada = { id: "p1", name: "X-Salada", pickup_only: false };
const sukita = { id: "p2", name: "Sukita 2L", pickup_only: true };

function line(product, fields = {}) {
  return {
    key: `k-${product.id}`,
    productId: product.id,
    product,
    selection: { g1: { o1: 1 } },
    note: "sem cebola",
    quantity: 2,
    totalCents: 3800,
    ...fields,
  };
}

const quote = {
  address: {
    cep: "74730010",
    street: "Avenida Liberdade",
    neighborhood: "Conjunto Riviera",
    city: "Goiânia",
    state: "GO",
  },
  matched: true,
  zones: [riviera],
  min_order_cents: 0,
};

function form(fields = {}) {
  return {
    name: "Maria",
    phone: "(62) 99999-8888",
    cpf: "529.982.247-25",
    fulfillment: "delivery",
    cep: "74730-010",
    street: "Avenida Liberdade",
    number: "10",
    complement: "",
    zoneId: "z1",
    ...fields,
  };
}

describe("formatPhone", () => {
  test.each([
    ["6", "(6"],
    ["62", "(62"],
    ["629", "(62) 9"],
    ["6299999", "(62) 99999"],
    ["62999998888", "(62) 99999-8888"],
    ["6233334444", "(62) 3333-4444"],
    ["(62) 99999-88889999", "(62) 99999-8888"],
    ["", ""],
  ])("formats %p as %p", (input, expected) => {
    expect(formatPhone(input)).toBe(expected);
  });
});

describe("formatCep", () => {
  test.each([
    ["74730", "74730"],
    ["747300", "74730-0"],
    ["74730010", "74730-010"],
    ["74730-0109", "74730-010"],
    ["abc", ""],
  ])("formats %p as %p", (input, expected) => {
    expect(formatCep(input)).toBe(expected);
  });
});

describe("zoneChoice", () => {
  test("picks the only matching zone by itself", () => {
    expect(zoneChoice(quote)).toEqual({
      kind: "matched",
      zones: [riviera],
      zoneId: "z1",
    });
  });

  test("asks which part when the neighborhood has more than one fee", () => {
    const choice = zoneChoice({
      ...quote,
      zones: [novoMundo90, novoMundoDepois],
    });

    expect(choice).toEqual({
      kind: "part",
      zones: [novoMundo90, novoMundoDepois],
      zoneId: null,
    });
  });

  test("offers the whole list when the CEP neighborhood is not found", () => {
    const choice = zoneChoice({
      ...quote,
      matched: false,
      zones: [riviera, novoMundo90],
    });

    expect(choice).toEqual({
      kind: "list",
      zones: [riviera, novoMundo90],
      zoneId: null,
    });
  });

  test("says there is no delivery when the store has no zones", () => {
    expect(zoneChoice({ ...quote, matched: false, zones: [] })).toEqual({
      kind: "none",
      zones: [],
      zoneId: null,
    });
  });

  test("waits while there is no quote", () => {
    expect(zoneChoice(null)).toEqual({ kind: "none", zones: [], zoneId: null });
  });
});

describe("pickupOnlyNames", () => {
  test("lists the products that cannot be delivered", () => {
    expect(pickupOnlyNames([line(xSalada), line(sukita)])).toEqual([
      "Sukita 2L",
    ]);
    expect(pickupOnlyNames([line(xSalada)])).toEqual([]);
  });
});

describe("checkoutTotals", () => {
  const lines = [line(xSalada), line(sukita, { totalCents: 1200 })];

  test("adds the fee of the chosen zone on delivery", () => {
    expect(checkoutTotals(lines, "delivery", riviera)).toEqual({
      subtotalCents: 5000,
      feeCents: 400,
      totalCents: 5400,
    });
  });

  test("has no fee on pickup or before the zone is chosen", () => {
    expect(checkoutTotals(lines, "pickup", riviera).feeCents).toBe(0);
    expect(checkoutTotals(lines, "delivery", null)).toEqual({
      subtotalCents: 5000,
      feeCents: 0,
      totalCents: 5000,
    });
  });
});

describe("validateCheckout", () => {
  const lines = [line(xSalada)];

  test("accepts a complete delivery", () => {
    expect(validateCheckout(form(), { lines, quote })).toEqual({});
  });

  test("accepts pickup without an address", () => {
    const pickup = form({
      fulfillment: "pickup",
      cep: "",
      number: "",
      zoneId: null,
    });

    expect(validateCheckout(pickup, { lines, quote: null })).toEqual({});
  });

  test.each([
    [{ name: "  " }, "name", "Informe seu nome."],
    [{ phone: "(62) 9999" }, "phone", "Informe um telefone com DDD."],
    [{ cpf: "529.982.247-24" }, "cpf", "Confira o CPF."],
    [{ fulfillment: null }, "fulfillment", "Escolha entrega ou retirada."],
    [{ street: " " }, "street", "Informe a rua."],
    [{ number: "" }, "number", "Informe o número."],
    [{ zoneId: null }, "zoneId", "Escolha o seu bairro."],
  ])("flags %p", (fields, field, message) => {
    expect(validateCheckout(form(fields), { lines, quote })).toEqual({
      [field]: message,
    });
  });

  test("asks for the CEP before anything else of the address", () => {
    const errors = validateCheckout(form({ cep: "7473" }), {
      lines,
      quote: null,
    });

    expect(errors).toEqual({ cep: "Informe o CEP para calcular a entrega." });
  });

  test("blocks delivery of pickup-only products", () => {
    const errors = validateCheckout(form(), {
      lines: [line(xSalada), line(sukita)],
      quote,
    });

    expect(errors).toEqual({
      fulfillment: "Sukita 2L é só para retirada no balcão.",
    });
  });
});

describe("orderPayload", () => {
  test("sends the cart and the delivery address", () => {
    expect(
      orderPayload(form({ complement: "casa 2" }), {
        lines: [line(xSalada)],
        quote,
      }),
    ).toEqual({
      customerName: "Maria",
      customerPhone: "(62) 99999-8888",
      customerCpf: "529.982.247-25",
      fulfillment: "delivery",
      deliveryAddress: {
        cep: "74730-010",
        street: "Avenida Liberdade",
        number: "10",
        complement: "casa 2",
        neighborhood: "Conjunto Riviera",
        zoneId: "z1",
      },
      items: [
        {
          productId: "p1",
          selection: { g1: { o1: 1 } },
          note: "sem cebola",
          quantity: 2,
        },
      ],
    });
  });

  test("sends no address on pickup", () => {
    const payload = orderPayload(form({ fulfillment: "pickup" }), {
      lines: [line(xSalada)],
      quote,
    });

    expect(payload.deliveryAddress).toBeUndefined();
  });
});

describe("isCompleteCep", () => {
  test.each([
    ["74730-010", true],
    ["74730010", true],
    ["7473-0010", false],
    ["74730-01", false],
    [undefined, false],
  ])("%p is complete: %p", (value, expected) => {
    expect(isCompleteCep(value)).toBe(expected);
  });
});

describe("zoneLabel", () => {
  test("adds the detail only when there is one", () => {
    expect(zoneLabel(riviera)).toBe("Conjunto Riviera");
    expect(zoneLabel(novoMundo90)).toBe("Jardim Novo Mundo (até a quadra 90)");
  });
});
