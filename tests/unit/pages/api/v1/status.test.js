import database from "infra/database.js";
import status from "pages/api/v1/status/index.js";

jest.mock("infra/database.js", () => ({
  query: jest.fn(),
}));

function createResponse() {
  const response = {
    statusCode: undefined,
    headers: {},
    body: undefined,
    status: jest.fn((code) => {
      response.statusCode = code;
      return response;
    }),
    setHeader: jest.fn((name, value) => {
      response.headers[name] = value;
    }),
    json: jest.fn((body) => {
      response.body = body;
      return response;
    }),
  };
  return response;
}

beforeEach(() => {
  jest.resetAllMocks();
});

describe("status handler", () => {
  test("returns 405 and the Allow header for methods other than GET", async () => {
    const response = createResponse();

    await status({ method: "DELETE" }, response);

    expect(response.statusCode).toBe(405);
    expect(response.headers.Allow).toBe("GET");
    expect(database.query).not.toHaveBeenCalled();
  });

  test("returns 503 without leaking the error when the database is down", async () => {
    database.query.mockRejectedValue(
      new Error("connect ECONNREFUSED 127.0.0.1:5432"),
    );
    jest.spyOn(console, "error").mockImplementation(() => {});
    const response = createResponse();

    await status({ method: "GET" }, response);

    expect(response.statusCode).toBe(503);
    expect(JSON.stringify(response.body)).not.toContain("ECONNREFUSED");
    expect(console.error).toHaveBeenCalled();
  });

  test("queries opened connections only for the configured database", async () => {
    database.query
      .mockResolvedValueOnce({ rows: [{ server_version: "17.12" }] })
      .mockResolvedValueOnce({ rows: [{ max_connections: "100" }] })
      .mockResolvedValueOnce({ rows: [{ count: 1 }] });
    const response = createResponse();

    await status({ method: "GET" }, response);

    expect(database.query).toHaveBeenCalledWith({
      text: expect.stringContaining("WHERE datname = $1"),
      values: [process.env.POSTGRES_DB],
    });
    expect(response.body.dependencies.database).toEqual({
      version: "17.12",
      max_connections: 100,
      opened_connections: 1,
    });
  });
});
