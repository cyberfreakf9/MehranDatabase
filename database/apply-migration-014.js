
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const dbPath = path.join(__dirname, "mehranautos.db");
const migrationPath = path.join(
    __dirname,
    "migrations",
    "014_customer_saved_vehicles.sql"
);

const migrationVersion = "014_customer_saved_vehicles";

const db = new Database(dbPath);

try {
    db.pragma("foreign_keys = ON");

    if (!fs.existsSync(migrationPath)) {
        throw new Error("Migration SQL file not found.");
    }

    const alreadyApplied = db.prepare(`
        SELECT version
        FROM schema_migrations
        WHERE version = ?
    `).get(migrationVersion);

    if (alreadyApplied) {
        console.log("Migration 014 has already been applied.");
    } else {
        const migrationSQL = fs.readFileSync(
            migrationPath,
            "utf8"
        );

        const applyMigration = db.transaction(() => {
            db.exec(migrationSQL);

            db.prepare(`
                INSERT INTO schema_migrations (version, applied_at)
                VALUES (?, datetime('now'))
            `).run(migrationVersion);
        });

        applyMigration();

        console.log("MIGRATION 014: SUCCESS");
        console.log("Customer saved vehicles migration applied.");
    }
} catch (error) {
    console.error("MIGRATION 014: FAILED");
    console.error(error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
