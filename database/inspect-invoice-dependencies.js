
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
  path.join(__dirname, "mehranautos.db"),
  { readonly: true }
);

const tables = [
  "orders",
  "order_items",
  "order_addresses",
  "payments",
  "refunds",
  "return_refunds",
  "store_settings"
];

try {
  for (const table of tables) {
    console.log(`\n========== ${table.toUpperCase()} ==========`);

    const exists = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name = ?
    `).get(table);

    if (!exists) {
      console.log("Table not found.");
      continue;
    }

    console.log("COLUMNS:");
    console.table(db.pragma(`table_info(${table})`));

    console.log("FOREIGN KEYS:");
    console.table(db.pragma(`foreign_key_list(${table})`));

    console.log("INDEXES:");
    console.table(
      db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'index'
          AND tbl_name = ?
        ORDER BY name
      `).all(table)
    );
  }

  console.log("\n========== STORE SETTINGS ==========");
  console.log("Setting keys and groups:");

  const settingsColumns = db.pragma("table_info(store_settings)");
  console.table(settingsColumns);

} catch (error) {
  console.error("INSPECTION FAILED:", error);
  process.exitCode = 1;
} finally {
  db.close();
}
