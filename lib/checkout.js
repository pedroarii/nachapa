// Regras do checkout que rodam no navegador. Elas só adiantam os erros para o
// cliente: o servidor valida tudo de novo e calcula preço e taxa sozinho.

import { normalizeCpf } from "lib/cpf.js";

const PHONE_PATTERN = /^[0-9]{10,13}$/;
const CEP_PATTERN = /^\d{5}-?\d{3}$/;

function digits(value, max) {
  return String(value ?? "")
    .replace(/\D/g, "")
    .slice(0, max);
}

export function formatPhone(value) {
  const phone = digits(value, 11);
  if (phone.length === 0) return "";
  if (phone.length <= 2) return `(${phone}`;

  const area = phone.slice(0, 2);
  const rest = phone.slice(2);
  // Celular começa com 9 e tem 5 números antes do traço; fixo tem 4.
  const split = rest.startsWith("9") ? 5 : 4;
  if (rest.length <= split) return `(${area}) ${rest}`;
  return `(${area}) ${rest.slice(0, split)}-${rest.slice(split)}`;
}

export function formatCep(value) {
  const cep = digits(value, 8);
  return cep.length > 5 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : cep;
}

export function isCompleteCep(value) {
  return CEP_PATTERN.test(String(value ?? "").trim());
}

// O que a tela mostra depois de consultar o CEP:
// matched = bairro encontrado com uma taxa só; part = bairro com mais de uma
// taxa (o cliente diz qual parte); list = bairro não encontrado (o cliente
// escolhe na lista da loja); none = sem consulta ou loja sem entrega.
export function zoneChoice(quote) {
  const zones = quote?.zones ?? [];
  if (zones.length === 0) return { kind: "none", zones: [], zoneId: null };
  if (!quote.matched) return { kind: "list", zones, zoneId: null };
  if (zones.length > 1) return { kind: "part", zones, zoneId: null };
  return { kind: "matched", zones, zoneId: zones[0].id };
}

export function zoneLabel(zone) {
  return zone.detail ? `${zone.name} (${zone.detail})` : zone.name;
}

export function pickupOnlyNames(lines) {
  return lines
    .filter((line) => line.product.pickup_only)
    .map((line) => line.product.name);
}

export function checkoutTotals(lines, fulfillment, zone) {
  const subtotalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
  const feeCents = fulfillment === "delivery" && zone ? zone.fee_cents : 0;
  return { subtotalCents, feeCents, totalCents: subtotalCents + feeCents };
}

function validateAddress(form, { lines, quote }) {
  const pickupOnly = pickupOnlyNames(lines);
  if (pickupOnly.length > 0) {
    const names = pickupOnly.join(", ");
    const verb = pickupOnly.length === 1 ? "é" : "são";
    return { fulfillment: `${names} ${verb} só para retirada no balcão.` };
  }
  if (!isCompleteCep(form.cep) || !quote) {
    return { cep: "Informe o CEP para calcular a entrega." };
  }

  const errors = {};
  if (!form.street.trim()) errors.street = "Informe a rua.";
  if (!form.number.trim()) errors.number = "Informe o número.";
  if (!quote.zones.some((zone) => zone.id === form.zoneId)) {
    errors.zoneId = "Escolha o seu bairro.";
  }
  return errors;
}

// Devolve { campo: mensagem } só com os campos que precisam de correção.
export function validateCheckout(form, context) {
  const errors = {};
  if (!form.name.trim()) errors.name = "Informe seu nome.";
  if (!PHONE_PATTERN.test(digits(form.phone, 13))) {
    errors.phone = "Informe um telefone com DDD.";
  }
  if (!normalizeCpf(form.cpf)) errors.cpf = "Confira o CPF.";

  if (form.fulfillment === "delivery") {
    return { ...errors, ...validateAddress(form, context) };
  }
  if (form.fulfillment !== "pickup") {
    errors.fulfillment = "Escolha entrega ou retirada.";
  }
  return errors;
}

export function orderPayload(form, { lines, quote }) {
  const payload = {
    customerName: form.name,
    customerPhone: form.phone,
    customerCpf: form.cpf,
    fulfillment: form.fulfillment,
    items: lines.map(({ productId, selection, note, quantity }) => ({
      productId,
      selection,
      note,
      quantity,
    })),
  };
  if (form.fulfillment !== "delivery") return payload;

  return {
    ...payload,
    deliveryAddress: {
      cep: form.cep,
      street: form.street,
      number: form.number,
      complement: form.complement,
      neighborhood: quote?.address.neighborhood ?? "",
      zoneId: form.zoneId,
    },
  };
}
