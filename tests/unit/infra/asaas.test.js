import asaas, { AsaasError } from "infra/asaas.js";

const API_URL = "https://api-sandbox.asaas.com/v3";
const API_KEY = "$aact_hmlg_chave_de_teste";

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

let env;

beforeEach(() => {
  env = { url: process.env.ASAAS_API_URL, key: process.env.ASAAS_API_KEY };
  process.env.ASAAS_API_URL = API_URL;
  process.env.ASAAS_API_KEY = API_KEY;
  global.fetch = jest.fn();
});

afterEach(() => {
  process.env.ASAAS_API_URL = env.url;
  process.env.ASAAS_API_KEY = env.key;
  if (env.url === undefined) delete process.env.ASAAS_API_URL;
  if (env.key === undefined) delete process.env.ASAAS_API_KEY;
});

describe("asaas.request", () => {
  test("sends a GET with the query string and the API key", async () => {
    fetch.mockResolvedValue(jsonResponse(200, { object: "list", data: [] }));

    const body = await asaas.request({
      path: "/customers",
      query: { limit: 1, cpfCnpj: "123" },
    });

    expect(body).toEqual({ object: "list", data: [] });
    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe(`${API_URL}/customers?limit=1&cpfCnpj=123`);
    expect(options.method).toBe("GET");
    expect(options.headers).toMatchObject({
      access_token: API_KEY,
      "User-Agent": "nachapa",
    });
    expect(options.body).toBeUndefined();
    expect(options.signal).toBeInstanceOf(AbortSignal);
  });

  test("sends a JSON body on POST", async () => {
    fetch.mockResolvedValue(jsonResponse(200, { id: "cus_1" }));

    await asaas.request({
      method: "POST",
      path: "/customers",
      body: { name: "Maria" },
    });

    const [, options] = fetch.mock.calls[0];
    expect(options.method).toBe("POST");
    expect(options.headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(options.body)).toEqual({ name: "Maria" });
  });

  test("uses the store API key when one is given", async () => {
    fetch.mockResolvedValue(jsonResponse(200, {}));

    await asaas.request({ path: "/myAccount", apiKey: "$aact_loja" });

    expect(fetch.mock.calls[0][1].headers.access_token).toBe("$aact_loja");
  });

  test.each(["ASAAS_API_URL", "ASAAS_API_KEY"])(
    "fails fast when %s is not set",
    async (name) => {
      delete process.env[name];

      await expect(asaas.request({ path: "/customers" })).rejects.toThrow(name);
      expect(fetch).not.toHaveBeenCalled();
    },
  );

  test("throws AsaasError with the Asaas messages when the API rejects", async () => {
    fetch.mockResolvedValue(
      jsonResponse(400, {
        errors: [
          { code: "invalid_cpfCnpj", description: "CPF inválido." },
          { code: "invalid_name", description: "Nome obrigatório." },
        ],
      }),
    );

    const error = await asaas
      .request({ method: "POST", path: "/customers", body: {} })
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(AsaasError);
    expect(error.statusCode).toBe(400);
    expect(error.message).toBe("CPF inválido. Nome obrigatório.");
    expect(error.codes).toEqual(["invalid_cpfCnpj", "invalid_name"]);
  });

  test("throws AsaasError when the error has no JSON body", async () => {
    fetch.mockResolvedValue({
      ok: false,
      status: 401,
      json: jest.fn().mockRejectedValue(new SyntaxError("Unexpected end")),
    });

    const error = await asaas
      .request({ path: "/customers" })
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(AsaasError);
    expect(error.statusCode).toBe(401);
    expect(error.message).toBe("Asaas respondeu 401.");
  });

  test("wraps network failures without leaking the API key", async () => {
    fetch.mockRejectedValue(new TypeError("fetch failed"));

    const error = await asaas
      .request({ path: "/customers" })
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(AsaasError);
    expect(error.statusCode).toBe(503);
    expect(error.message).toBe("Não foi possível falar com o Asaas.");
    expect(error.cause).toBeInstanceOf(TypeError);
    expect(JSON.stringify(error)).not.toContain(API_KEY);
  });
});
