import cep from "infra/cep.js";
import { NotFoundError, ValidationError } from "infra/errors.js";

function jsonResponse(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: jest.fn().mockResolvedValue(body),
  };
}

const brasilApiBody = {
  cep: "74210010",
  state: "GO",
  city: "Goiânia",
  neighborhood: "Setor Bueno",
  street: "Avenida T 2",
  service: "open-cep",
};

const viaCepBody = {
  cep: "74210-010",
  logradouro: "Avenida T 2",
  bairro: "Setor Bueno",
  localidade: "Goiânia",
  uf: "GO",
};

const address = {
  cep: "74210010",
  street: "Avenida T 2",
  neighborhood: "Setor Bueno",
  city: "Goiânia",
  state: "GO",
};

beforeEach(() => {
  global.fetch = jest.fn();
  jest.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  console.error.mockRestore();
});

describe("cep.lookup", () => {
  test("returns the address from BrasilAPI", async () => {
    fetch.mockResolvedValueOnce(jsonResponse(200, brasilApiBody));

    await expect(cep.lookup("74210-010")).resolves.toEqual(address);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0][0]).toBe(
      "https://brasilapi.com.br/api/cep/v1/74210010",
    );
    expect(fetch.mock.calls[0][1].signal).toBeInstanceOf(AbortSignal);
  });

  test("falls back to ViaCEP when BrasilAPI is down", async () => {
    fetch
      .mockRejectedValueOnce(new TypeError("fetch failed"))
      .mockResolvedValueOnce(jsonResponse(200, viaCepBody));

    await expect(cep.lookup("74210010")).resolves.toEqual(address);
    expect(fetch.mock.calls[1][0]).toBe(
      "https://viacep.com.br/ws/74210010/json/",
    );
  });

  test("falls back to ViaCEP when BrasilAPI answers with an error", async () => {
    fetch
      .mockResolvedValueOnce(jsonResponse(500, {}))
      .mockResolvedValueOnce(jsonResponse(200, viaCepBody));

    await expect(cep.lookup("74210010")).resolves.toEqual(address);
  });

  test("keeps empty street and neighborhood for city-wide CEPs", async () => {
    fetch.mockResolvedValueOnce(
      jsonResponse(200, {
        ...brasilApiBody,
        cep: "75690000",
        street: "",
        neighborhood: undefined,
        city: "Caldas Novas",
      }),
    );

    await expect(cep.lookup("75690000")).resolves.toEqual({
      cep: "75690000",
      street: "",
      neighborhood: "",
      city: "Caldas Novas",
      state: "GO",
    });
  });

  test("throws NotFoundError when no provider knows the CEP", async () => {
    fetch
      .mockResolvedValueOnce(jsonResponse(404, { name: "CepPromiseError" }))
      .mockResolvedValueOnce(jsonResponse(200, { erro: "true" }));

    await expect(cep.lookup("00000000")).rejects.toBeInstanceOf(NotFoundError);
  });

  test("throws a plain error when every provider fails", async () => {
    fetch.mockRejectedValue(new TypeError("fetch failed"));

    const error = await cep.lookup("74210010").catch((caught) => caught);

    expect(error).not.toBeInstanceOf(NotFoundError);
    expect(error.message).toBe("Não foi possível consultar o CEP agora.");
    expect(console.error).toHaveBeenCalled();
  });

  test.each(["", "1234567", "742100100", "abcdefgh", null])(
    "rejects the invalid CEP %p without calling providers",
    async (value) => {
      await expect(cep.lookup(value)).rejects.toBeInstanceOf(ValidationError);
      expect(fetch).not.toHaveBeenCalled();
    },
  );
});
