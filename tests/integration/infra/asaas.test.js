import asaas, { AsaasError } from "infra/asaas.js";

// Fala com o sandbox de verdade; só roda onde a chave existe (.env.development.local).
const describeSandbox = process.env.ASAAS_API_KEY ? describe : describe.skip;

describeSandbox("Asaas sandbox", () => {
  test("uses the sandbox, never production", () => {
    expect(process.env.ASAAS_API_URL).toBe("https://api-sandbox.asaas.com/v3");
  });

  test("lists customers with the platform key", async () => {
    const body = await asaas.request({
      path: "/customers",
      query: { limit: 1 },
    });

    expect(body.object).toBe("list");
    expect(Array.isArray(body.data)).toBe(true);
  });

  test("rejects an invalid key with AsaasError 401", async () => {
    const error = await asaas
      .request({ path: "/customers", apiKey: "$aact_hmlg_invalida" })
      .catch((caught) => caught);

    expect(error).toBeInstanceOf(AsaasError);
    expect(error.statusCode).toBe(401);
  });
});
