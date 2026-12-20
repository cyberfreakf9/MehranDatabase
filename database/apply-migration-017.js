
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const dbPath = path.join(__dirname, "mehranautos.db");
const migrationPath = path.join(
  __dirname,
  "migrations",
  "017_customer_address_book.sql"
);

const backupPath = path.join(
  __dirname,
  "mehranautos.before-migration-017.db"
);

async function main() {
  const db = new Database(dbPath);

  try {
    db.pragma("foreign_keys = ON");

    const existing = db.prepare(`
      SELECT version
      FROM schema_migrations
      WHERE version = ?
    `).get("017_customer_address_book");

    if (existing) {
      console.log("Migration 017 is already applied.");
      return;
    }

    if (fs.existsSync(backupPath)) {
      throw new Error(
        "Backup already exists. Do not overwrite it. Check the database first."
      );
    }

    // Complete backup before applying migration.
    await db.backup(backupPath);
    console.log("BACKUP CREATED:", backupPath);

    const migrationSQL = fs.readFileSync(migrationPath, "utf8");

    const applyMigration = db.transaction(() => {
      db.exec(migrationSQL);

      db.prepare(`
        INSERT INTO schema_migrations (version, applied_at)
        VALUES (?, datetime('now'))
      `).run("017_customer_address_book");
    });

    applyMigration();

    console.log("\nMIGRATION 017 APPLIED SUCCESSFULLY");

    console.log("\nNEW TABLE:");
    console.table(
      db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name = 'user_addresses'
      `).all()
    );

    console.log("\nMIGRATION RECORD:");
    console.table(
      db.prepare(`
        SELECT *
        FROM schema_migrations
        WHERE version = ?
      `).all("017_customer_address_book")
    );

    console.log("\nFOREIGN KEY CHECK:");
    console.table(db.pragma("foreign_key_check"));

    console.log(
      "\nTOTAL TABLES:",
      db.prepare(`
        SELECT COUNT(*) AS count
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
      `).get().count
    );
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error("\nMIGRATION FAILED:", error);
  process.exitCode = 1;
});
