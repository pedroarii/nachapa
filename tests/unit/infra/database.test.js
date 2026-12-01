import { Client } from "pg";
import database from "infra/database.js";

jest.mock("pg", () => {
  const client = {
    connect: jest.fn(),
    query: jest.fn(),
    end: jest.fn(),
  };

  return { Client: jest.fn(() => client) };
});

function getClient() {
  return new Client();
}

beforeEach(() => {
  jest.clearAllMocks();
});

describe("database.query", () => {
  test("returns the query result and closes the connection", async () => {
    const client = getClient();
    client.query.mockResolvedValue({ rows: [{ sum: 2 }] });

    const result = await database.query("SELECT 1 + 1 AS sum;");

    expect(result.rows).toEqual([{ sum: 2 }]);
    expect(client.query).toHaveBeenCalledWith("SELECT 1 + 1 AS sum;");
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  test("closes the connection when the query fails", async () => {
    const client = getClient();
    client.query.mockRejectedValue(new Error("syntax error"));

    await expect(database.query("SELEC 1;")).rejects.toThrow("syntax error");
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  test("connects using the DATABASE_URL connection string", async () => {
    getClient().query.mockResolvedValue({ rows: [] });
    jest.clearAllMocks();

    await database.query("SELECT 1;");

    expect(Client).toHaveBeenCalledWith({
      connectionString: process.env.DATABASE_URL,
    });
  });

  test("fails fast when DATABASE_URL is not set", async () => {
    const databaseUrl = process.env.DATABASE_URL;
    delete process.env.DATABASE_URL;

    try {
      await expect(database.query("SELECT 1;")).rejects.toThrow("DATABASE_URL");
      expect(Client).not.toHaveBeenCalled();
    } finally {
      process.env.DATABASE_URL = databaseUrl;
    }
  });
});

describe("database.transaction", () => {
  test("commits and returns what the callback returns", async () => {
    const client = getClient();
    client.query.mockResolvedValue({ rows: [] });

    const result = await database.transaction(async (tx) => {
      await tx.query("INSERT 1;");
      return "pronto";
    });

    expect(result).toBe("pronto");
    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN;",
      "INSERT 1;",
      "COMMIT;",
    ]);
    expect(client.end).toHaveBeenCalledTimes(1);
  });

  test("rolls back and rethrows when the callback fails", async () => {
    const client = getClient();
    client.query.mockResolvedValue({ rows: [] });

    await expect(
      database.transaction(async () => {
        throw new Error("falhou no meio");
      }),
    ).rejects.toThrow("falhou no meio");

    expect(client.query.mock.calls.map(([sql]) => sql)).toEqual([
      "BEGIN;",
      "ROLLBACK;",
    ]);
    expect(client.end).toHaveBeenCalledTimes(1);
  });
});
