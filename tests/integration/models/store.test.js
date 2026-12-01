import { NotFoundError, ValidationError } from "infra/errors.js";
import store from "models/store.js";
import orchestrator from "tests/orchestrator.js";

beforeAll(async () => {
  await orchestrator.waitForAllServices();
});

beforeEach(async () => {
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("store.findOneBySlug", () => {
  test("finds XGordo, created by the migrations", async () => {
    const xgordo = await store.findOneBySlug("xgordo");

    expect(xgordo).toMatchObject({
      slug: "xgordo",
      name: "X Gordo Express",
      status: "active",
    });
  });

  test("throws NotFoundError for an unknown slug", async () => {
    await expect(store.findOneBySlug("nao-existe")).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });
});

describe("store.create", () => {
  test("creates an active store with id and timestamps", async () => {
    const created = await store.create({
      slug: "pitdog-do-ze",
      name: "Pitdog do Zé",
    });

    expect(created).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      slug: "pitdog-do-ze",
      name: "Pitdog do Zé",
      status: "active",
      order_counter: 0,
      delivery_min_order_cents: 0,
      created_at: expect.any(Date),
      updated_at: expect.any(Date),
    });
    expect(await store.findOneBySlug("pitdog-do-ze")).toEqual(created);
  });

  test("rejects a slug already in use", async () => {
    await expect(
      store.create({ slug: "xgordo", name: "Outra XGordo" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  test.each(["", "X-Gordo", "pit dog", "-pitdog", "pitdog-", "a".repeat(64)])(
    "rejects the invalid slug %p",
    async (slug) => {
      await expect(
        store.create({ slug, name: "Pitdog" }),
      ).rejects.toBeInstanceOf(ValidationError);
    },
  );

  test("rejects an empty name", async () => {
    await expect(
      store.create({ slug: "pitdog", name: "   " }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
