
const Database = require("better-sqlite3");

const db = new Database("./database/mehranautos.db");

try {
  console.log("\nALL DATABASE TABLES:");

  const tables = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
    ORDER BY name
  `).all();

  console.log(tables);
  console.log("\nTOTAL TABLES:", tables.length);

  console.log("\nMIGRATION HISTORY:");

  console.log(
    db.prepare(`
      SELECT version, applied_at
      FROM schema_migrations
      ORDER BY version
    `).all()
  );

  console.log("\nFOREIGN KEY CHECK:");
  console.log(db.pragma("foreign_key_check"));

} finally {
  db.close();
}