import {
  NOTE_MAX_LENGTH,
  groupHint,
  groupQuantity,
  itemTotalCents,
  removeOption,
  selectOption,
  validateItem,
} from "lib/item.js";

const carne = {
  id: "carne",
  name: "Escolha a carne",
  min_select: 1,
  max_select: 1,
  allow_repeat: false,
  options: [
    { id: "hamburguer", name: "Hambúrguer", price_cents: 0 },
    { id: "frango", name: "Frango", price_cents: 100 },
  ],
};

const cortesia = {
  id: "cortesia",
  name: "Cortesia",
  min_select: 0,
  max_select: 2,
  allow_repeat: false,
  options: [
    { id: "abacaxi", name: "Abacaxi", price_cents: 0 },
    { id: "cebola", name: "Cebola frita", price_cents: 0 },
    { id: "milho", name: "Milho", price_cents: 0 },
  ],
};

const combo = {
  id: "combo",
  name: "Combo",
  min_select: 0,
  max_select: 1,
  allow_repeat: true,
  options: [{ id: "guarana", name: "Combo Guaraná", price_cents: 1600 }],
};

const adicionais = {
  id: "adicionais",
  name: "Adicionais",
  min_select: 0,
  max_select: 3,
  allow_repeat: true,
  options: [
    { id: "bacon", name: "Bacon", price_cents: 600 },
    { id: "cheddar", name: "Cheddar", price_cents: 500 },
  ],
};

const product = {
  id: "x-salada",
  name: "X-Salada",
  price_cents: 1900,
  option_groups: [carne, cortesia, combo, adicionais],
};

function pick(group, ...optionIds) {
  return optionIds.reduce(
    (selection, optionId) => selectOption(selection, group, optionId),
    {},
  );
}

describe("selectOption", () => {
  test("swaps the choice in a single-choice group", () => {
    const selection = pick(carne, "hamburguer", "frango");

    expect(selection).toEqual({ carne: { frango: 1 } });
  });

  test("keeps a required single choice when it is picked again", () => {
    expect(pick(carne, "frango", "frango")).toEqual({ carne: { frango: 1 } });
  });

  test("unselects an optional single choice when it is picked again", () => {
    expect(pick(combo, "guarana", "guarana")).toEqual({ combo: {} });
  });

  test("toggles options in a multiple-choice group", () => {
    expect(pick(cortesia, "abacaxi", "cebola", "abacaxi")).toEqual({
      cortesia: { cebola: 1 },
    });
  });

  test("ignores a choice beyond the group maximum", () => {
    expect(pick(cortesia, "abacaxi", "cebola", "milho")).toEqual({
      cortesia: { abacaxi: 1, cebola: 1 },
    });
  });

  test("adds one more unit when the group allows repeats", () => {
    expect(pick(adicionais, "bacon", "bacon", "cheddar")).toEqual({
      adicionais: { bacon: 2, cheddar: 1 },
    });
  });

  test("stops repeating at the group maximum", () => {
    const selection = pick(adicionais, "bacon", "bacon", "bacon", "cheddar");

    expect(groupQuantity(selection, adicionais)).toBe(3);
    expect(selection.adicionais).toEqual({ bacon: 3 });
  });

  test("does not change the selection it receives", () => {
    const selection = Object.freeze({
      adicionais: Object.freeze({ bacon: 1 }),
    });

    expect(() => selectOption(selection, adicionais, "bacon")).not.toThrow();
    expect(selection.adicionais.bacon).toBe(1);
  });
});

describe("removeOption", () => {
  test("removes one unit at a time", () => {
    const selection = removeOption(
      pick(adicionais, "bacon", "bacon"),
      adicionais,
      "bacon",
    );

    expect(selection).toEqual({ adicionais: { bacon: 1 } });
    expect(removeOption(selection, adicionais, "bacon")).toEqual({
      adicionais: {},
    });
  });

  test("does nothing when the option is not selected", () => {
    expect(removeOption({}, adicionais, "bacon")).toEqual({ adicionais: {} });
  });
});

describe("itemTotalCents", () => {
  test("adds the options to the product price and multiplies by quantity", () => {
    const selection = {
      carne: { frango: 1 },
      combo: { guarana: 1 },
      adicionais: { bacon: 2 },
    };

    // (19,00 + 1,00 + 16,00 + 2 × 6,00) × 2
    expect(itemTotalCents(product, { selection, quantity: 2 })).toBe(9600);
  });

  test("is the product price when nothing is selected", () => {
    expect(itemTotalCents(product, { selection: {}, quantity: 1 })).toBe(1900);
  });
});

describe("validateItem", () => {
  const valid = { selection: { carne: { hamburguer: 1 } }, quantity: 1 };

  test("accepts a complete item", () => {
    expect(validateItem(product, { ...valid, note: "sem cebola" })).toEqual([]);
  });

  test("requires the minimum of each group", () => {
    expect(validateItem(product, { selection: {}, quantity: 1 })).toEqual([
      "Escolha a carne: selecione 1 opção.",
    ]);
  });

  test("rejects more options than the group maximum", () => {
    const selection = {
      ...valid.selection,
      adicionais: { bacon: 3, cheddar: 1 },
    };

    expect(validateItem(product, { selection, quantity: 1 })).toEqual([
      "Adicionais: selecione no máximo 3.",
    ]);
  });

  test("rejects repeated options when the group does not allow it", () => {
    const selection = { ...valid.selection, cortesia: { abacaxi: 2 } };

    expect(validateItem(product, { selection, quantity: 1 })).toEqual([
      "Cortesia: cada opção só pode ser escolhida uma vez.",
    ]);
  });

  test("rejects groups and options that are not on the product", () => {
    expect(
      validateItem(product, {
        selection: { ...valid.selection, bebidas: { coca: 1 } },
        quantity: 1,
      }),
    ).toEqual(["Opção inválida para este produto."]);
    expect(
      validateItem(product, {
        selection: { carne: { picanha: 1 } },
        quantity: 1,
      }),
    ).toContain("Opção inválida para este produto.");
  });

  test.each([0, 1.5, -1, "2", 100])("rejects quantity %p", (quantity) => {
    expect(validateItem(product, { ...valid, quantity })).toEqual([
      "Quantidade inválida.",
    ]);
  });

  test.each([0, 1.5, -2, "1"])("rejects option amount %p", (amount) => {
    const selection = { ...valid.selection, adicionais: { bacon: amount } };

    expect(validateItem(product, { selection, quantity: 1 })).toEqual([
      "Opção inválida para este produto.",
    ]);
  });

  test("limits the note length", () => {
    const note = "a".repeat(NOTE_MAX_LENGTH + 1);

    expect(validateItem(product, { ...valid, note })).toEqual([
      `A observação pode ter até ${NOTE_MAX_LENGTH} caracteres.`,
    ]);
  });
});

describe("groupHint", () => {
  test.each([
    [carne, "Obrigatório · escolha 1"],
    [{ ...carne, max_select: 2, min_select: 2 }, "Obrigatório · escolha 2"],
    [{ ...cortesia, min_select: 1 }, "Obrigatório · escolha de 1 a 2"],
    [cortesia, "Opcional · até 2"],
    [combo, "Opcional · até 1"],
  ])("describes the rules of %#", (group, hint) => {
    expect(groupHint(group)).toBe(hint);
  });
});
