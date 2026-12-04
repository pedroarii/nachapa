import { execFile } from "node:child_process";
import database from "infra/database.js";
import orchestrator from "tests/orchestrator.js";

const BASE = "http://localhost:3000";
const PASSWORD = "senha-forte-da-chapa";

// Cria a conta pelo mesmo script que o dono vai usar; a senha vai pelo stdin.
function createUser(args, password = PASSWORD) {
  return new Promise((resolve) => {
    const child = execFile(
      "node",
      [
        "--disable-warning=MODULE_TYPELESS_PACKAGE_JSON",
        "infra/scripts/create-user.js",
        ...args,
      ],
      { env: process.env },
      (error, stdout, stderr) =>
        resolve({ code: error?.code ?? 0, stdout, stderr }),
    );
    child.stdin.end(`${password}\n`);
  });
}

function signIn(email, password, ip = "203.0.113.10") {
  return fetch(`${BASE}/api/auth/sign-in/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: BASE,
      "x-real-ip": ip,
    },
    body: JSON.stringify({ email, password }),
  });
}

function sessionCookie(response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

beforeAll(async () => {
  await orchestrator.waitForAllServices();
  await orchestrator.clearDatabase();
  await orchestrator.runPendingMigrations();
});

describe("npm run users:create", () => {
  test("creates a staff account tied to the store, with a hashed password", async () => {
    const result = await createUser([
      "--store",
      "xgordo",
      "--email",
      "Dono@XGordo.com.br",
      "--name",
      "Dono XGordo",
    ]);

    expect(result.code).toBe(0);
    expect(result.stdout).toContain("Conta criada: dono@xgordo.com.br");
    expect(result.stdout).not.toContain(PASSWORD);
    const saved = await database.query(`
      SELECT u.name, u.email, s.slug, a.provider_id, a.password
        FROM users u
        JOIN stores s ON s.id = u.store_id
        JOIN accounts a ON a.user_id = u.id;`);
    expect(saved.rows).toEqual([
      {
        name: "Dono XGordo",
        email: "dono@xgordo.com.br",
        slug: "xgordo",
        provider_id: "credential",
        password: expect.not.stringContaining(PASSWORD),
      },
    ]);
  });

  test.each([
    [
      ["--store", "nao-existe", "--email", "a@b.com", "--name", "A"],
      "Loja não encontrada.",
    ],
    [
      ["--store", "xgordo", "--email", "dono@xgordo.com.br", "--name", "B"],
      "Já existe uma conta com esse e-mail.",
    ],
    [
      ["--store", "xgordo", "--email", "nao-e-email", "--name", "C"],
      "Informe um e-mail válido.",
    ],
    [
      ["--store", "xgordo", "--email", "c@xgordo.com.br"],
      "Informe o nome da pessoa.",
    ],
  ])("refuses %p", async (args, message) => {
    const result = await createUser(args);

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(message);
  });

  test("refuses a short password", async () => {
    const result = await createUser(
      ["--store", "xgordo", "--email", "d@xgordo.com.br", "--name", "D"],
      "curta",
    );

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "A senha precisa ter pelo menos 10 caracteres.",
    );
  });
});

describe("login do painel", () => {
  test("sends whoever is not logged in to the login page", async () => {
    const response = await fetch(`${BASE}/painel`, { redirect: "manual" });

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe("/painel/entrar");
  });

  test("refuses a wrong password", async () => {
    const response = await signIn("dono@xgordo.com.br", "senha-errada-123");

    expect(response.status).toBe(401);
  });

  test("does not let anyone sign up from outside", async () => {
    const response = await fetch(`${BASE}/api/auth/sign-up/email`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: BASE },
      body: JSON.stringify({
        email: "intruso@teste.com",
        password: "senha-do-intruso",
        name: "Intruso",
      }),
    });

    expect(response.status).toBe(400);
    const count = await database.query("SELECT count(*)::int FROM users;");
    expect(count.rows[0].count).toBe(1);
  });

  test("opens the panel with the store after signing in", async () => {
    const login = await signIn("dono@xgordo.com.br", PASSWORD);
    expect(login.status).toBe(200);

    const panel = await fetch(`${BASE}/painel`, {
      headers: { cookie: sessionCookie(login) },
      redirect: "manual",
    });

    expect(panel.status).toBe(200);
    const html = await panel.text();
    expect(html).toContain("Dono XGordo");
    expect(html).toContain("X Gordo Express");
  });

  test("keeps the session cookie away from scripts", async () => {
    const login = await signIn("dono@xgordo.com.br", PASSWORD);
    const cookie = login.headers
      .getSetCookie()
      .find((value) => value.includes("session_token"));

    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  test("blocks repeated wrong passwords from the same address", async () => {
    const ip = "203.0.113.99";
    const statuses = [];
    for (let attempt = 0; attempt < 6; attempt += 1) {
      statuses.push(
        (await signIn("dono@xgordo.com.br", "chute-errado-1", ip)).status,
      );
    }

    expect(statuses.slice(0, 5)).toEqual([401, 401, 401, 401, 401]);
    expect(statuses[5]).toBe(429);
  });
});
