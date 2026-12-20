
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
  path.join(__dirname, "mehranautos.db"),
  { readonly: true }
);

try {
  for (const table of ["users", "order_addresses", "orders"]) {
    console.log(`\n========== ${table.toUpperCase()} ==========`);

    const exists = db
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?"
      )
      .get(table);

    if (!exists) {
      console.log("Table not found.");
      continue;
    }

    console.table(db.pragma(`table_info(${table})`));
    console.log("FOREIGN KEYS:");
    console.table(db.pragma(`foreign_key_list(${table})`));
    console.log("INDEXES:");
    console.table(
      db.prepare(
        "SELECT name, sql FROM sqlite_master WHERE type = 'index' AND tbl_name = ?"
      ).all(table)
    );
  }
} catch (error) {
  console.error("INSPECTION FAILED:", error);
  process.exitCode = 1;
} finally {
  db.close();
}
