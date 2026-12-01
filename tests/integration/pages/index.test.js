import orchestrator from "tests/orchestrator.js";

let response;
let html;

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
  response = await fetch("http://localhost:3000/");
  html = (await response.text()).replace(/\s/g, " ");
});

describe("GET /", () => {
  test("renders the XGordo menu", () => {
    expect(response.status).toBe(200);
    expect(html).toContain("X Gordo Express");
    expect(html).toContain("Sanduíches tradicionais");
    expect(html).toContain("X-Gordo");
    expect(html).toContain("R$ 40,00");
  });

  test("links each category in the navigation", () => {
    expect(html).toMatch(/href="#categoria-[0-9a-f-]+"/);
  });

  test("flags products sold only for pickup", () => {
    expect(html).toContain("Só no balcão");
  });

  test("uses the self-hosted product photos", () => {
    expect(html).toContain("/stores/xgordo/x-gordo.webp");
    expect(html).not.toContain("anota.ai");
  });
});
