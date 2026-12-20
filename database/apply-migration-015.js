
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const dbPath = path.join(__dirname, "mehranautos.db");
const backupPath = path.join(
  __dirname,
  "mehranautos.before-migration-015.db"
);
const migrationPath = path.join(
  __dirname,
  "migrations",
  "015_product_reviews_and_ratings.sql"
);

const migrationVersion = "015_product_reviews_and_ratings";

async function main() {
  if (!fs.existsSync(dbPath)) {
    throw new Error("Main database file not found.");
  }

  if (!fs.existsSync(migrationPath)) {
    throw new Error("Migration SQL file not found.");
  }

  if (fs.existsSync(backupPath)) {
    throw new Error(
      "Backup already exists. Do not overwrite it. Check the existing backup first."
    );
  }

  const db = new Database(dbPath);

  try {
    db.pragma("foreign_keys = ON");

    const existingMigration = db.prepare(`
      SELECT version
      FROM schema_migrations
      WHERE version = ?
    `).get(migrationVersion);

    if (existingMigration) {
      console.log("Migration 015 is already applied.");
      return;
    }

    const existingTables = [
      "product_reviews",
      "review_images",
      "review_helpful_votes",
      "review_events",
    ];

    for (const table of existingTables) {
      const found = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
      `).get(table);

      if (found) {
        throw new Error(
          `Unexpected existing table: ${table}. Stop and inspect the database.`
        );
      }
    }

    const foreignKeyIssues = db.pragma("foreign_key_check");

    if (foreignKeyIssues.length > 0) {
      throw new Error(
        "Existing database has foreign key violations. Migration cancelled."
      );
    }

    console.log("Creating database backup...");

    await db.backup(backupPath);

    console.log("BACKUP CREATED:", backupPath);

    const migrationSQL = fs.readFileSync(
      migrationPath,
      "utf8"
    );

    console.log("Applying Migration 015...");

    const applyMigration = db.transaction(() => {
      db.exec(migrationSQL);

      db.prepare(`
        INSERT INTO schema_migrations (version, applied_at)
        VALUES (?, CURRENT_TIMESTAMP)
      `).run(migrationVersion);
    });

    applyMigration();

    console.log("MIGRATION 015: SUCCESS");

    const tables = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name IN (
          'product_reviews',
          'review_images',
          'review_helpful_votes',
          'review_events'
        )
      ORDER BY name
    `).all();

    console.log("\nCREATED TABLES:");
    console.table(tables);

    const migrationRecord = db.prepare(`
      SELECT version, applied_at
      FROM schema_migrations
      WHERE version = ?
    `).get(migrationVersion);

    console.log("\nMIGRATION RECORD:");
    console.log(migrationRecord);

    const fkCheck = db.pragma("foreign_key_check");

    console.log("\nFOREIGN KEY CHECK:");
    console.log(fkCheck);

    const tableCount = db.prepare(`
      SELECT COUNT(*) AS total
      FROM sqlite_master
      WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
    `).get();

    console.log("\nTOTAL DATABASE TABLES:", tableCount.total);

    if (tables.length !== 4 || fkCheck.length !== 0) {
      throw new Error("Post-migration verification failed.");
    }
  } finally {
    db.close();
  }
}

main().catch((error) => {
  console.error("\nMIGRATION 015 FAILED:");
  console.error(error);
  process.exitCode = 1;
});
