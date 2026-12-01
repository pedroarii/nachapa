import migrator from "../migrator.js";

const [dir] = process.argv.slice(2);

try {
  const appliedMigrations = await migrator.runPendingMigrations({ dir });

  if (appliedMigrations.length === 0) {
    console.log("Nenhuma migration pendente.");
  }

  for (const migration of appliedMigrations) {
    console.log(`Migration aplicada: ${migration.name}`);
  }
} catch (error) {
  console.error("Falha ao rodar as migrations:", error.message);
  process.exitCode = 1;
}
