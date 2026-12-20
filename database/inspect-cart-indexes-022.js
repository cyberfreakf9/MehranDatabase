
const Database = require("better-sqlite3");
const path = require("path");

const dbPath = path.join(__dirname, "mehranautos.db");
const db = new Database(dbPath, { readonly: true });

try {
    console.log("\n========================================");
    console.log("MIGRATION 022 - CART INDEX INSPECTION");
    console.log("========================================\n");

    console.log("TABLE COLUMNS:");
    console.table(
        db.prepare("PRAGMA table_info(shopping_cart_items)").all()
    );

    console.log("\nINDEX LIST:");
    const indexes = db
        .prepare("PRAGMA index_list(shopping_cart_items)")
        .all();

    console.table(indexes);

    console.log("\nEXACT INDEX DEFINITIONS:");
    const indexDefinitions = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'index'
          AND tbl_name = 'shopping_cart_items'
        ORDER BY name
    `).all();

    console.table(indexDefinitions);

    console.log("\nCART TABLE TRIGGERS:");
    const triggers = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = 'shopping_cart_items'
        ORDER BY name
    `).all();

    console.table(triggers);

    console.log("\nFOREIGN KEY DEFINITIONS:");
    console.table(
        db.prepare("PRAGMA foreign_key_list(shopping_cart_items)").all()
    );

    console.log("\nINSPECTION COMPLETED.");
} catch (error) {
    console.error("\nINSPECTION FAILED:");
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
