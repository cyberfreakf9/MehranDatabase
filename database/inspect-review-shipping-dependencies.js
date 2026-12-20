
const Database = require("better-sqlite3");

const db = new Database("./database/mehranautos.db", {
  readonly: true,
});

try {
  const tables = ["shipment_items", "return_items"];

  for (const table of tables) {
    console.log(`\n${table.toUpperCase()} STRUCTURE:`);
    console.table(db.pragma(`table_info(${table})`));

    console.log(`${table.toUpperCase()} FOREIGN KEYS:`);
    console.table(db.pragma(`foreign_key_list(${table})`));

    const sql = db.prepare(`
      SELECT sql
      FROM sqlite_master
      WHERE type = 'table' AND name = ?
    `).get(table);

    console.log(`${table.toUpperCase()} CREATE SQL:`);
    console.log(sql?.sql || "TABLE NOT FOUND");
  }
} finally {
  db.close();
}
