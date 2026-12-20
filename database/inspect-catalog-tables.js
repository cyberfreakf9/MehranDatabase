
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "mehranautos.db");
const db = new Database(dbPath);

try {
  for (const table of ["brands", "categories"]) {
    console.log(`\n========== ${table.toUpperCase()} ==========`);

    const tableInfo = db.pragma(`table_info(${table})`);

    console.log("\nCOLUMNS:");
    console.table(tableInfo);

    const foreignKeys = db.pragma(
      `foreign_key_list(${table})`
    );

    console.log("\nFOREIGN KEYS:");
    console.table(foreignKeys);

    const indexes = db.pragma(
      `index_list(${table})`
    );

    console.log("\nINDEXES:");
    console.table(indexes);

    const schema = db.prepare(`
      SELECT sql
      FROM sqlite_master
      WHERE type = 'table' AND name = ?
    `).get(table);

    console.log("\nCREATE TABLE SQL:");
    console.log(schema?.sql || "Table not found");
  }

  console.log("\nCATALOG TABLE INSPECTION: SUCCESS");

} catch (error) {
  console.error("INSPECTION FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
