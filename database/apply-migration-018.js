
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const databasePath = path.join(__dirname, "mehranautos.db");
const migrationPath = path.join(
    __dirname,
    "migrations",
    "018_invoice_management.sql"
);

const backupPath = path.join(
    __dirname,
    "mehranautos.before-migration-018.db"
);

if (!fs.existsSync(databasePath)) {
    throw new Error("Database file not found.");
}

if (!fs.existsSync(migrationPath)) {
    throw new Error("Migration SQL file not found.");
}

if (fs.existsSync(backupPath)) {
    throw new Error(
        "Backup already exists. Do not overwrite it. Check the existing backup first."
    );
}

const db = new Database(databasePath);

try {
    db.pragma("foreign_keys = ON");

    const migrationVersion = "018_invoice_management";

    const existingMigration = db.prepare(`
        SELECT version
        FROM schema_migrations
        WHERE version = ?
    `).get(migrationVersion);

    if (existingMigration) {
        throw new Error("Migration 018 is already recorded.");
    }

    const migrationSQL = fs.readFileSync(migrationPath, "utf8");

    // Create a backup before modifying the database.
    db.backup(backupPath).then(() => {
        try {
            console.log("DATABASE BACKUP CREATED:");
            console.log(backupPath);

            db.transaction(() => {
                db.exec(migrationSQL);

                db.prepare(`
                    INSERT INTO schema_migrations (version)
                    VALUES (?)
                `).run(migrationVersion);

                const violations = db.pragma("foreign_key_check");

                if (violations.length > 0) {
                    throw new Error(
                        "Foreign key violations: " +
                        JSON.stringify(violations)
                    );
                }
            })();

            console.log("\nMIGRATION 018: SUCCESS");

            const tables = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                  AND name NOT LIKE 'sqlite_%'
                ORDER BY name
            `).all();

            console.log("\nTOTAL TABLES:", tables.length);

            console.log("\nNEW INVOICE TABLES:");
            console.table(
                tables.filter(table =>
                    table.name.startsWith("invoice")
                )
            );

            console.log("\nMIGRATION HISTORY:");
            console.table(
                db.prepare(`
                    SELECT version, applied_at
                    FROM schema_migrations
                    ORDER BY version
                `).all()
            );

            console.log("\nFOREIGN KEY CHECK:");
            console.log(db.pragma("foreign_key_check"));

        } catch (error) {
            console.error("\nMIGRATION 018 FAILED:");
            console.error(error);
            process.exitCode = 1;
        } finally {
            db.close();
        }
    }).catch(error => {
        console.error("\nDATABASE BACKUP FAILED:");
        console.error(error);
        db.close();
        process.exitCode = 1;
    });

} catch (error) {
    console.error("\nMIGRATION NOT APPLIED:");
    console.error(error);
    db.close();
    process.exitCode = 1;
}
