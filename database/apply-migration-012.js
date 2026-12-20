
const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");

const dbPath = path.join(__dirname, "mehranautos.db");

const migrationPath = path.join(
  __dirname,
  "migrations",
  "012_store_settings_and_configuration.sql"
);

const migrationVersion =
  "012_store_settings_and_configuration";

const db = new Database(dbPath);

try {
  db.pragma("foreign_keys = ON");

  const migrationSQL = fs.readFileSync(
    migrationPath,
    "utf8"
  );

  const applyMigration = db.transaction(() => {
    const existing = db.prepare(`
      SELECT version
      FROM schema_migrations
      WHERE version = ?
    `).get(migrationVersion);

    if (existing) {
      throw new Error(
        "Migration 012 has already been applied."
      );
    }

    db.exec(migrationSQL);

    db.prepare(`
      INSERT INTO schema_migrations
      (version, applied_at)
      VALUES (?, datetime('now'))
    `).run(migrationVersion);
  });

  applyMigration();

  console.log("MIGRATION 012: SUCCESS");
  console.log(
    "Store settings and configuration migration applied."
  );

} catch (error) {
  console.error("MIGRATION 012: FAILED");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
