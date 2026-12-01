import orchestrator from "tests/orchestrator.js";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

describe("GET /api/v1/status", () => {
  test("returns 200 with the current status", async () => {
    const response = await fetch("http://localhost:3000/api/v1/status");
    expect(response.status).toBe(200);

    const responseBody = await response.json();

    const parsedUpdatedAt = new Date(responseBody.updated_at).toISOString();
    expect(responseBody.updated_at).toBe(parsedUpdatedAt);

    const { database } = responseBody.dependencies;
    expect(database.version).toMatch(/^\d+\.\d+/);
    expect(Number.isInteger(database.max_connections)).toBe(true);
    expect(database.max_connections).toBeGreaterThan(0);
    expect(database.opened_connections).toBe(1);
  });
});

describe("POST /api/v1/status", () => {
  test("returns 405 and the allowed methods", async () => {
    const response = await fetch("http://localhost:3000/api/v1/status", {
      method: "POST",
    });

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET");
  });
});
