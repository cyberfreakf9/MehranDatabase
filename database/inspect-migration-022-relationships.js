
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
    path.join(__dirname, "mehranautos.db"),
    { readonly: true }
);

const tables = [
    "products",
    "product_variants",
    "order_items",
    "return_items",
    "return_requests",
    "product_reviews",
    "review_helpful_votes",
    "review_events",
    "product_vehicle_compatibility",
    "inventory"
];

try {
    console.log("\n============================================");
    console.log("MIGRATION 022 - RELATIONSHIP INSPECTION");
    console.log("============================================");

    for (const table of tables) {
        console.log(`\n\n========== ${table.toUpperCase()} ==========`);

        const definition = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(table);

        console.log("\nTABLE DEFINITION:");
        console.log(definition?.sql ?? "TABLE NOT FOUND");

        console.log("\nCOLUMNS:");
        console.table(db.prepare(`PRAGMA table_info("${table}")`).all());

        console.log("\nINDEXES:");
        console.table(db.prepare(`PRAGMA index_list("${table}")`).all());

        console.log("\nINDEX DEFINITIONS:");
        const indexes = db.prepare(`
            SELECT name, sql
            FROM sqlite_master
            WHERE type = 'index'
              AND tbl_name = ?
            ORDER BY name
        `).all(table);

        console.table(indexes);

        console.log("\nFOREIGN KEYS:");
        console.table(db.prepare(`PRAGMA foreign_key_list("${table}")`).all());

        console.log("\nTRIGGERS:");
        const triggers = db.prepare(`
            SELECT name, sql
            FROM sqlite_master
            WHERE type = 'trigger'
              AND tbl_name = ?
            ORDER BY name
        `).all(table);

        console.table(triggers);
    }

    console.log("\n\nINSPECTION COMPLETED.");
} catch (error) {
    console.error("\nINSPECTION FAILED:");
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
