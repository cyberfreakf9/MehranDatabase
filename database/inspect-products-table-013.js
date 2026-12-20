
const Database = require("better-sqlite3");
const path = require("node:path");

const db = new Database(
  path.join(__dirname, "mehranautos.db")
);

try {
  console.log("\nPRODUCTS TABLE STRUCTURE:");

  const table = db.prepare(`
    SELECT sql
    FROM sqlite_master
    WHERE type = 'table'
      AND name = 'products'
  `).get();

  if (!table) {
    throw new Error("Products table not found.");
  }

  console.log(table.sql);

  console.log("\nCOLUMNS:");
  console.table(db.pragma("table_info(products)"));

  console.log("\nFOREIGN KEYS:");
  console.table(db.pragma("foreign_key_list(products)"));

  console.log("\nINDEXES:");
  console.table(db.pragma("index_list(products)"));

  console.log("\nPRODUCTS TABLE INSPECTION: SUCCESS");

} catch (error) {
  console.error("\nINSPECTION FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
