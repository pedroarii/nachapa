// Regras de montagem de um item do cardápio. A seleção tem o formato
// { [groupId]: { [optionId]: quantidade } } e nunca é alterada no lugar.

export const NOTE_MAX_LENGTH = 140;
export const MAX_QUANTITY = 20;

const INVALID_OPTION = "Opção inválida para este produto.";

function isPositiveInteger(value) {
  return Number.isInteger(value) && value > 0;
}

function sum(values) {
  return values.reduce((total, value) => total + value, 0);
}

function withGroup(selection, group, chosen) {
  return { ...selection, [group.id]: chosen };
}

export function groupQuantity(selection, group) {
  return sum(Object.values(selection[group.id] ?? {}));
}

export function removeOption(selection, group, optionId) {
  const { [optionId]: current = 0, ...rest } = selection[group.id] ?? {};
  const chosen = current > 1 ? { ...rest, [optionId]: current - 1 } : rest;
  return withGroup(selection, group, chosen);
}

export function selectOption(selection, group, optionId) {
  const chosen = selection[group.id] ?? {};
  const current = chosen[optionId] ?? 0;

  if (group.max_select === 1) {
    if (current === 0) return withGroup(selection, group, { [optionId]: 1 });
    return group.min_select > 0 ? selection : withGroup(selection, group, {});
  }
  if (current > 0 && !group.allow_repeat) {
    return removeOption(selection, group, optionId);
  }
  if (groupQuantity(selection, group) >= group.max_select) return selection;
  return withGroup(selection, group, { ...chosen, [optionId]: current + 1 });
}

export function itemTotalCents(product, { selection, quantity }) {
  const optionsCents = sum(
    product.option_groups.flatMap((group) =>
      group.options.map(
        (option) =>
          option.price_cents * (selection[group.id]?.[option.id] ?? 0),
      ),
    ),
  );
  return (product.price_cents + optionsCents) * quantity;
}

function hasInvalidOption(product, selection) {
  return Object.entries(selection ?? {}).some(([groupId, chosen]) => {
    const group = product.option_groups.find(({ id }) => id === groupId);
    if (!group) return true;
    return Object.entries(chosen ?? {}).some(
      ([optionId, amount]) =>
        !isPositiveInteger(amount) ||
        !group.options.some(({ id }) => id === optionId),
    );
  });
}

function minimumMessage({ min_select: min, max_select: max }) {
  const amount = `${min} ${min === 1 ? "opção" : "opções"}`;
  return min === max
    ? `selecione ${amount}.`
    : `selecione pelo menos ${amount}.`;
}

function validateGroup(group, chosen) {
  const amounts = Object.values(chosen ?? {}).filter(isPositiveInteger);
  const total = sum(amounts);

  if (total < group.min_select) {
    return [`${group.name}: ${minimumMessage(group)}`];
  }
  if (total > group.max_select) {
    return [`${group.name}: selecione no máximo ${group.max_select}.`];
  }
  if (!group.allow_repeat && amounts.some((amount) => amount > 1)) {
    return [`${group.name}: cada opção só pode ser escolhida uma vez.`];
  }
  return [];
}

export function validateItem(product, { selection, quantity, note = "" }) {
  const errors = [];

  if (!isPositiveInteger(quantity) || quantity > MAX_QUANTITY) {
    errors.push("Quantidade inválida.");
  }
  if (hasInvalidOption(product, selection)) {
    errors.push(INVALID_OPTION);
  }
  for (const group of product.option_groups) {
    errors.push(...validateGroup(group, selection?.[group.id]));
  }
  if (typeof note !== "string" || note.length > NOTE_MAX_LENGTH) {
    errors.push(`A observação pode ter até ${NOTE_MAX_LENGTH} caracteres.`);
  }
  return errors;
}

export function groupHint({ min_select: min, max_select: max }) {
  if (min === 0) return `Opcional · até ${max}`;
  if (min === max) return `Obrigatório · escolha ${min}`;
  return `Obrigatório · escolha de ${min} a ${max}`;
}
