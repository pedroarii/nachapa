const TIMEOUT_MS = 10000;

export class AsaasError extends Error {
  constructor(message, { statusCode, codes = [], cause } = {}) {
    super(message, { cause });
    this.name = "AsaasError";
    this.statusCode = statusCode;
    this.codes = codes;
  }
}

function requireEnv(name) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} não está configurada.`);
  return value;
}

function buildUrl(path, query) {
  const url = `${requireEnv("ASAAS_API_URL")}${path}`;
  const search = new URLSearchParams(query).toString();
  return search ? `${url}?${search}` : url;
}

async function errorFromResponse(response) {
  const body = await response.json().catch(() => ({}));
  const errors = Array.isArray(body.errors) ? body.errors : [];
  const message =
    errors.map(({ description }) => description).join(" ") ||
    `Asaas respondeu ${response.status}.`;

  return new AsaasError(message, {
    statusCode: response.status,
    codes: errors.map(({ code }) => code),
  });
}

// `apiKey` permite falar em nome da subconta de uma loja; sem ele usa a chave da plataforma.
async function request({ method = "GET", path, query, body, apiKey }) {
  const url = buildUrl(path, query);
  const headers = {
    access_token: apiKey ?? requireEnv("ASAAS_API_KEY"),
    "User-Agent": "nachapa",
  };
  if (body !== undefined) headers["Content-Type"] = "application/json";

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (cause) {
    throw new AsaasError("Não foi possível falar com o Asaas.", {
      statusCode: 503,
      cause,
    });
  }

  if (!response.ok) throw await errorFromResponse(response);
  return response.json();
}

const asaas = {
  request,
};

export default asaas;
