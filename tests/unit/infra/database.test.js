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

  test("uses the connection settings from the environment", async () => {
    getClient().query.mockResolvedValue({ rows: [] });
    jest.clearAllMocks();

    await database.query("SELECT 1;");

    expect(Client).toHaveBeenCalledWith({
      host: process.env.POSTGRES_HOST,
      port: process.env.POSTGRES_PORT,
      user: process.env.POSTGRES_USER,
      database: process.env.POSTGRES_DB,
      password: process.env.POSTGRES_PASSWORD,
    });
  });
});
