
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
    path.join(__dirname, "mehranautos.db")
);

try {
    db.pragma("foreign_keys = ON");

    console.log("\nSAVED VEHICLES TABLE:");

    const table = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name = 'user_saved_vehicles'
    `).get();

    if (!table) {
        throw new Error("user_saved_vehicles table not found.");
    }

    console.log("PASS: user_saved_vehicles");

    console.log("\nTABLE STRUCTURE:");
    console.table(db.pragma("table_info(user_saved_vehicles)"));

    console.log("\nFOREIGN KEYS:");
    console.table(db.pragma("foreign_key_list(user_saved_vehicles)"));

    console.log("\nINDEXES:");
    console.table(
        db.prepare(`
            SELECT name, sql
            FROM sqlite_master
            WHERE type = 'index'
            AND tbl_name = 'user_saved_vehicles'
            ORDER BY name
        `).all()
    );

    console.log("\nMIGRATION RECORD:");

    const migration = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        WHERE version = ?
    `).get("014_customer_saved_vehicles");

    if (!migration) {
        throw new Error("Migration record not found.");
    }

    console.table([migration]);

    console.log("\nFOREIGN KEY CHECK:");
    const foreignKeyErrors = db.pragma("foreign_key_check");
    console.table(foreignKeyErrors);

    if (foreignKeyErrors.length > 0) {
        throw new Error("Foreign key integrity check failed.");
    }

    const tableCount = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
    `).get();

    console.log("\nTOTAL DATABASE TABLES:", tableCount.total);

    console.log("\nCUSTOMER SAVED VEHICLES VERIFICATION: SUCCESS");

} catch (error) {
    console.error("\nVERIFICATION FAILED:", error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
