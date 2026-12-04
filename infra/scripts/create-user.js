import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { auth } from "../../lib/auth.js";
import database from "../database.js";

// Cria a conta de uma pessoa da equipe:
//   npm run users:create -- --store xgordo --email dono@xgordo.com.br --name "Dono"
// A senha é pedida sem aparecer na tela (ou lida do stdin), nunca por argumento,
// para não ficar no histórico do terminal.
const MIN_PASSWORD_LENGTH = 10;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

class InputError extends Error {}

async function readPassword() {
  const input = process.stdin;
  if (!input.isTTY) {
    let data = "";
    for await (const chunk of input) data += chunk;
    return data.split("\n")[0];
  }

  const prompt = createInterface({ input, output: process.stdout });
  prompt._writeToOutput = (text) => {
    if (text.startsWith("Senha")) process.stdout.write(text);
  };
  const password = await prompt.question("Senha (não aparece na tela): ");
  prompt.close();
  process.stdout.write("\n");
  return password;
}

async function findStoreId(slug) {
  const result = await database.query({
    text: "SELECT id FROM stores WHERE slug = $1;",
    values: [slug],
  });
  if (result.rowCount === 0) throw new InputError("Loja não encontrada.");
  return result.rows[0].id;
}

async function ensureNewEmail(email) {
  const result = await database.query({
    text: "SELECT 1 FROM users WHERE email = $1;",
    values: [email],
  });
  if (result.rowCount > 0) {
    throw new InputError("Já existe uma conta com esse e-mail.");
  }
}

async function main() {
  const { values } = parseArgs({
    options: {
      store: { type: "string" },
      email: { type: "string" },
      name: { type: "string" },
    },
  });
  const email = (values.email ?? "").trim().toLowerCase();
  const name = (values.name ?? "").trim();

  if (!EMAIL_PATTERN.test(email)) {
    throw new InputError("Informe um e-mail válido.");
  }
  if (!name) throw new InputError("Informe o nome da pessoa.");
  const storeId = await findStoreId(values.store ?? "");
  await ensureNewEmail(email);

  const password = await readPassword();
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new InputError(
      `A senha precisa ter pelo menos ${MIN_PASSWORD_LENGTH} caracteres.`,
    );
  }

  await auth.api.createUser({
    body: { email, password, name, role: "user", data: { storeId } },
  });
  console.log(`Conta criada: ${email}`);
}

try {
  await main();
  process.exit(0);
} catch (error) {
  console.error(
    error instanceof InputError
      ? error.message
      : `Falha ao criar a conta: ${error.message}`,
  );
  process.exit(1);
}
