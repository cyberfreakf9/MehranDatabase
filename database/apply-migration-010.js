
const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");

const db = new Database("./database/mehranautos.db");

try {
  db.pragma("foreign_keys = ON");

  const migrationVersion = "010_notifications_management";

  const alreadyApplied = db.prepare(`
    SELECT version
    FROM schema_migrations
    WHERE version = ?
  `).get(migrationVersion);

  if (alreadyApplied) {
    console.log("Migration 010 is already recorded. Nothing changed.");
    process.exitCode = 1;
  } else {
    const migrationPath = path.join(
      __dirname,
      "migrations",
      "010_notifications_management.sql"
    );

    const migrationSQL = fs.readFileSync(migrationPath, "utf8");

    const applyMigration = db.transaction(() => {
      db.exec(migrationSQL);

      db.prepare(`
        INSERT INTO schema_migrations (version)
        VALUES (?)
      `).run(migrationVersion);
    });

    applyMigration();

    console.log("Migration 010 applied successfully!");
  }

  console.log("\nNEW NOTIFICATION TABLES:");

  console.log(
    db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name IN (
          'notifications',
          'notification_preferences',
          'notification_deliveries',
          'notification_events'
        )
      ORDER BY name
    `).all()
  );

  console.log("\nMIGRATION RECORD:");

  console.log(
    db.prepare(`
      SELECT version, applied_at
      FROM schema_migrations
      WHERE version = ?
    `).get(migrationVersion) || "Not recorded"
  );

  console.log("\nFOREIGN KEY CHECK:");

  console.log(db.pragma("foreign_key_check"));

  console.log("\nTOTAL DATABASE TABLES:");

  console.log(
    db.prepare(`
      SELECT COUNT(*) AS total
      FROM sqlite_master
      WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
    `).get().total
  );

} catch (error) {
  console.error("\nMigration failed:", error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
