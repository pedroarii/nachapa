// Sacola: lista imutável de linhas { key, productId, selection, note, quantity }.
// Preços não são guardados; cada linha é recalculada a partir do cardápio atual.

import { ValidationError } from "infra/errors.js";
import { MAX_QUANTITY, itemTotalCents, validateItem } from "lib/item.js";

function isPlainObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeSelection(selection) {
  return Object.fromEntries(
    Object.keys(selection)
      .sort()
      .map((groupId) => {
        const chosen = selection[groupId];
        const options = Object.keys(chosen)
          .sort()
          .map((optionId) => [optionId, chosen[optionId]]);
        return [groupId, Object.fromEntries(options)];
      })
      .filter(([, chosen]) => Object.keys(chosen).length > 0),
  );
}

function lineKey(productId, selection, note) {
  return JSON.stringify([productId, selection, note]);
}

function clampQuantity(quantity) {
  return Math.min(quantity, MAX_QUANTITY);
}

export function indexProducts(categories) {
  return new Map(
    categories.flatMap((category) =>
      category.products.map((product) => [product.id, product]),
    ),
  );
}

export function addToCart(cart, product, { selection, quantity, note = "" }) {
  const errors = validateItem(product, { selection, quantity, note });
  if (errors.length > 0) throw new ValidationError(errors.join(" "));

  const normalized = normalizeSelection(selection);
  const trimmedNote = note.trim();
  const key = lineKey(product.id, normalized, trimmedNote);

  if (cart.some((line) => line.key === key)) {
    return cart.map((line) =>
      line.key === key
        ? { ...line, quantity: clampQuantity(line.quantity + quantity) }
        : line,
    );
  }
  return [
    ...cart,
    {
      key,
      productId: product.id,
      selection: normalized,
      note: trimmedNote,
      quantity,
    },
  ];
}

export function removeFromCart(cart, key) {
  return cart.filter((line) => line.key !== key);
}

export function setLineQuantity(cart, key, quantity) {
  if (quantity <= 0) return removeFromCart(cart, key);
  return cart.map((line) =>
    line.key === key ? { ...line, quantity: clampQuantity(quantity) } : line,
  );
}

export function cartLines(cart, productsById) {
  return cart.flatMap((line) => {
    const product = productsById.get(line.productId);
    if (!product || validateItem(product, line).length > 0) return [];
    return [{ ...line, product, totalCents: itemTotalCents(product, line) }];
  });
}

export function cartSummary(lines) {
  return lines.reduce(
    (summary, line) => ({
      count: summary.count + line.quantity,
      totalCents: summary.totalCents + line.totalCents,
    }),
    { count: 0, totalCents: 0 },
  );
}

export function optionLabels(product, selection) {
  return product.option_groups.flatMap((group) =>
    group.options.flatMap((option) => {
      const amount = selection[group.id]?.[option.id] ?? 0;
      if (amount === 0) return [];
      return [amount > 1 ? `${amount}× ${option.name}` : option.name];
    }),
  );
}

function isStoredLine(line) {
  return (
    isPlainObject(line) &&
    typeof line.key === "string" &&
    typeof line.productId === "string" &&
    isPlainObject(line.selection) &&
    typeof line.note === "string" &&
    Number.isInteger(line.quantity) &&
    line.quantity > 0 &&
    line.quantity <= MAX_QUANTITY
  );
}

// O conteúdo vem do navegador do cliente: tudo que não tiver o formato esperado é descartado.
export function parseStoredCart(stored) {
  try {
    const parsed = JSON.parse(stored);
    return Array.isArray(parsed) ? parsed.filter(isStoredLine) : [];
  } catch {
    return [];
  }
}
