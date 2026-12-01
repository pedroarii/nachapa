import database from "infra/database.js";

async function status(request, response) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    return response.status(405).json({ error: "Método não permitido." });
  }

  try {
    const dependencies = { database: await getDatabaseStatus() };

    return response.status(200).json({
      updated_at: new Date().toISOString(),
      dependencies,
    });
  } catch (error) {
    console.error("Falha ao consultar o status do banco de dados:", error);
    return response.status(503).json({ error: "Serviço indisponível." });
  }
}

async function getDatabaseStatus() {
  const versionResult = await database.query("SHOW server_version;");
  const maxConnectionsResult = await database.query("SHOW max_connections;");
  const openedConnectionsResult = await database.query({
    text: "SELECT count(*)::int FROM pg_stat_activity WHERE datname = $1;",
    values: [process.env.POSTGRES_DB],
  });

  return {
    version: versionResult.rows[0].server_version,
    max_connections: parseInt(maxConnectionsResult.rows[0].max_connections),
    opened_connections: openedConnectionsResult.rows[0].count,
  };
}

export default status;
