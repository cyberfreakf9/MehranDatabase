
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "mehranautos.db");
const db = new Database(dbPath);

try {
  const tables = db.prepare(`
    SELECT name, sql
    FROM sqlite_master
    WHERE type = 'table'
      AND (
        name LIKE '%vehicle%'
        OR name LIKE '%make%'
        OR name LIKE '%model%'
        OR name LIKE '%compatibility%'
      )
    ORDER BY name
  `).all();

  console.log("\nVEHICLE-RELATED TABLES:");

  if (tables.length === 0) {
    console.log("No matching tables found.");
  }

  for (const table of tables) {
    console.log(`\n========== ${table.name.toUpperCase()} ==========`);

    console.log("\nCREATE TABLE SQL:");
    console.log(table.sql);

    console.log("\nCOLUMNS:");
    console.table(
      db.pragma(`table_info("${table.name}")`)
    );

    console.log("\nFOREIGN KEYS:");
    console.table(
      db.pragma(`foreign_key_list("${table.name}")`)
    );

    console.log("\nINDEXES:");
    console.table(
      db.pragma(`index_list("${table.name}")`)
    );
  }

  console.log("\nVEHICLE TABLE INSPECTION: SUCCESS");

} catch (error) {
  console.error("\nINSPECTION FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
