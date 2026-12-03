import { NotFoundError, ValidationError } from "infra/errors.js";

const CEP_PATTERN = /^\d{5}-?\d{3}$/;
const TIMEOUT_MS = 5000;
const NOT_FOUND = Symbol("not found");

// Dois serviços gratuitos, na ordem: se o primeiro cair, tenta o segundo.
const PROVIDERS = [
  {
    name: "BrasilAPI",
    url: (cep) => `https://brasilapi.com.br/api/cep/v1/${cep}`,
    parse: (body) => ({
      street: body.street,
      neighborhood: body.neighborhood,
      city: body.city,
      state: body.state,
    }),
  },
  {
    name: "ViaCEP",
    url: (cep) => `https://viacep.com.br/ws/${cep}/json/`,
    notFound: (body) => Boolean(body.erro),
    parse: (body) => ({
      street: body.logradouro,
      neighborhood: body.bairro,
      city: body.localidade,
      state: body.uf,
    }),
  },
];

async function ask(provider, cep) {
  const response = await fetch(provider.url(cep), {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (response.status === 404) return NOT_FOUND;
  if (!response.ok)
    throw new Error(`${provider.name} respondeu ${response.status}`);

  const body = await response.json();
  if (provider.notFound?.(body)) return NOT_FOUND;

  const { street, neighborhood, city, state } = provider.parse(body);
  return {
    cep,
    street: street ?? "",
    neighborhood: neighborhood ?? "",
    city: city ?? "",
    state: state ?? "",
  };
}

async function lookup(rawCep) {
  const trimmed = typeof rawCep === "string" ? rawCep.trim() : "";
  if (!CEP_PATTERN.test(trimmed)) {
    throw new ValidationError("Informe um CEP com 8 números.");
  }
  const cep = trimmed.replace("-", "");

  let isKnownMissing = false;
  for (const provider of PROVIDERS) {
    try {
      const address = await ask(provider, cep);
      if (address !== NOT_FOUND) return address;
      isKnownMissing = true;
    } catch (error) {
      console.error(`Falha ao consultar o CEP no ${provider.name}:`, error);
    }
  }

  if (isKnownMissing) throw new NotFoundError("CEP não encontrado.");
  throw new Error("Não foi possível consultar o CEP agora.");
}

const cepService = {
  lookup,
};

export default cepService;
