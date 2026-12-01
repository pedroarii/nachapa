import { Client } from "pg";

async function query(queryObject) {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL não está configurada.");
  }

  const client = new Client({
    connectionString: process.env.DATABASE_URL,
  });

  try {
    await client.connect();
    return await client.query(queryObject);
  } finally {
    await client.end();
  }
}

const database = {
  query,
};

export default database;
