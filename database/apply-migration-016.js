
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const dbPath = path.join(__dirname, "mehranautos.db");
const migrationPath = path.join(
    __dirname,
    "migrations",
    "016_discounts_and_coupons.sql"
);

const backupPath = path.join(
    __dirname,
    "mehranautos.before-migration-016.db"
);

const migrationVersion = "016_discounts_and_coupons";

if (!fs.existsSync(dbPath)) {
    throw new Error("Main database file not found.");
}

if (!fs.existsSync(migrationPath)) {
    throw new Error("Migration SQL file not found.");
}

if (fs.existsSync(backupPath)) {
    throw new Error(
        "Backup already exists. Check it before running this script again: " +
        backupPath
    );
}

const db = new Database(dbPath);

try {
    db.pragma("foreign_keys = ON");

    const alreadyApplied = db.prepare(`
        SELECT version
        FROM schema_migrations
        WHERE version = ?
    `).get(migrationVersion);

    if (alreadyApplied) {
        console.log("Migration 016 is already applied.");
        process.exitCode = 0;
    } else {
        // Create a backup before modifying the database.
        db.backup(backupPath);

        console.log("DATABASE BACKUP CREATED:");
        console.log(backupPath);

        const migrationSQL = fs.readFileSync(
            migrationPath,
            "utf8"
        );

        const applyMigration = db.transaction(() => {
            db.exec(migrationSQL);

            db.prepare(`
                INSERT INTO schema_migrations (
                    version,
                    applied_at
                )
                VALUES (?, CURRENT_TIMESTAMP)
            `).run(migrationVersion);
        });

        applyMigration();

        console.log("\nMIGRATION 016 APPLIED SUCCESSFULLY.");

        console.log("\nCREATED TABLES:");

        const tables = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name IN ('coupons', 'coupon_usage')
            ORDER BY name
        `).all();

        console.table(tables);

        console.log("\nMIGRATION RECORD:");

        const record = db.prepare(`
            SELECT version, applied_at
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        console.table([record]);

        console.log("\nFOREIGN KEY CHECK:");

        const foreignKeyErrors = db.pragma("foreign_key_check");

        console.log(foreignKeyErrors);

        if (foreignKeyErrors.length > 0) {
            throw new Error("Foreign key check failed.");
        }

        console.log("\nTOTAL DATABASE TABLES:");

        const count = db.prepare(`
            SELECT COUNT(*) AS total
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
        `).get();

        console.log(count.total);
    }
} catch (error) {
    console.error("\nMIGRATION 016 FAILED:");
    console.error(error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
