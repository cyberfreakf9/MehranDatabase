
const Database = require("better-sqlite3");

const db = new Database("./database/mehranautos.db", {
  readonly: true,
});

const tables = [
  "users",
  "products",
  "orders",
  "order_items",
  "shipments",
  "shipment_events",
  "order_status_history",
];

try {
  for (const table of tables) {
    console.log(`\n========== ${table.toUpperCase()} ==========`);

    const exists = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table' AND name = ?
    `).get(table);

    if (!exists) {
      console.log("TABLE NOT FOUND");
      continue;
    }

    console.log("COLUMNS:");
    console.table(db.pragma(`table_info(${table})`));

    console.log("FOREIGN KEYS:");
    console.table(db.pragma(`foreign_key_list(${table})`));

    console.log("INDEXES:");
    console.table(db.pragma(`index_list(${table})`));

    console.log("TABLE SQL:");
    const sql = db.prepare(`
      SELECT sql
      FROM sqlite_master
      WHERE type = 'table' AND name = ?
    `).get(table);

    console.log(sql?.sql);
  }
} finally {
  db.close();
}
