
const Database = require("better-sqlite3");
const path = require("node:path");

const db = new Database(
  path.join(__dirname, "mehranautos.db")
);

try {
  const expectedTables = [
    "vehicle_makes",
    "vehicle_models",
    "vehicle_variants",
    "product_vehicle_compatibility"
  ];

  console.log("\nVEHICLE COMPATIBILITY TABLES:");

  for (const name of expectedTables) {
    const table = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name = ?
    `).get(name);

    if (!table) {
      throw new Error(`Missing table: ${name}`);
    }

    console.log(`PASS: ${name}`);
  }

  console.log("\nTABLE STRUCTURES:");

  for (const name of expectedTables) {
    console.log(`\n${name.toUpperCase()}`);
    console.table(db.pragma(`table_info("${name}")`));
  }

  console.log("\nCOMPATIBILITY INDEXES:");

  console.table(
    db.prepare(`
      SELECT name, tbl_name
      FROM sqlite_master
      WHERE type = 'index'
        AND (
          tbl_name LIKE 'vehicle_%'
          OR tbl_name = 'product_vehicle_compatibility'
        )
      ORDER BY tbl_name, name
    `).all()
  );

  console.log("\nMIGRATION RECORD:");

  const migration = db.prepare(`
    SELECT version, applied_at
    FROM schema_migrations
    WHERE version = ?
  `).get("013_vehicle_compatibility");

  if (!migration) {
    throw new Error("Migration record not found.");
  }

  console.table([migration]);

  console.log("\nFOREIGN KEY CHECK:");

  const foreignKeyErrors = db.pragma("foreign_key_check");

  console.table(foreignKeyErrors);

  if (foreignKeyErrors.length > 0) {
    throw new Error("Foreign key violations detected.");
  }

  const totalTables = db.prepare(`
    SELECT COUNT(*) AS count
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
  `).get().count;

  console.log(`\nTOTAL DATABASE TABLES: ${totalTables}`);

  console.log("\nVEHICLE COMPATIBILITY VERIFICATION: SUCCESS");

} catch (error) {
  console.error("\nVERIFICATION FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
