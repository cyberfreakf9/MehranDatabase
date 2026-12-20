
const Database = require("better-sqlite3");

const db = new Database("./database/mehranautos.db");

const migrations = [
  "001_users_and_auth",
  "002_products_and_catalog",
  "003_inventory_management",
  "004_shopping_cart_and_wishlist",
  "005_orders_management"
];

try {
  db.pragma("foreign_keys = ON");

  const repair = db.transaction(() => {
    const insert = db.prepare(`
      INSERT INTO schema_migrations (version)
      VALUES (?)
    `);

    for (const version of migrations) {
      const exists = db.prepare(`
        SELECT version
        FROM schema_migrations
        WHERE version = ?
      `).get(version);

      if (!exists) {
        insert.run(version);
        console.log(`Recorded: ${version}`);
      } else {
        console.log(`Already recorded: ${version}`);
      }
    }
  });

  repair();

  console.log("\nMigration history repair completed.");

  console.log("\nVERIFIED MIGRATION HISTORY:");
  console.log(
    db.prepare(`
      SELECT version, applied_at
      FROM schema_migrations
      ORDER BY version
    `).all()
  );

} catch (error) {
  console.error("\nRepair failed:", error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
