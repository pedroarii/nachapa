import { Client } from "pg";

function createClient() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL não está configurada.");
  }

  return new Client({
    connectionString: process.env.DATABASE_URL,
  });
}

async function query(queryObject) {
  const client = createClient();

  try {
    await client.connect();
    return await client.query(queryObject);
  } finally {
    await client.end();
  }
}

// Roda o callback numa única conexão entre BEGIN e COMMIT; qualquer erro desfaz tudo.
async function transaction(callback) {
  const client = createClient();

  try {
    await client.connect();
    await client.query("BEGIN;");
    try {
      const result = await callback(client);
      await client.query("COMMIT;");
      return result;
    } catch (error) {
      await client.query("ROLLBACK;");
      throw error;
    }
  } finally {
    await client.end();
  }
}

const database = {
  query,
  transaction,
};

export default database;
