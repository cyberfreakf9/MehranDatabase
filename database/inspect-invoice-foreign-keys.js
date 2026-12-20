
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
    path.join(__dirname, "mehranautos.db"),
    { readonly: true }
);

try {
    const tables = [
        "orders",
        "order_items",
        "payments",
        "refunds",
        "invoices",
        "invoice_items",
        "invoice_credit_notes"
    ];

    for (const table of tables) {
        console.log(`\n========== ${table.toUpperCase()} ==========\n`);

        const schema = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table' AND name = ?
        `).get(table);

        if (!schema) {
            console.log("Table does not exist yet.");
            continue;
        }

        console.log(schema.sql);

        console.log("\nCOLUMNS:");
        console.table(
            db.prepare(`PRAGMA table_info("${table}")`).all()
        );

        console.log("\nFOREIGN KEYS:");
        console.table(
            db.prepare(`PRAGMA foreign_key_list("${table}")`).all()
        );

        console.log("\nINDEXES:");
        console.table(
            db.prepare(`PRAGMA index_list("${table}")`).all()
        );
    }

    console.log("\n========== MIGRATION 018 INDEX DEFINITIONS ==========\n");

    const migrationPath = path.join(
        __dirname,
        "migrations",
        "018_invoice_management.sql"
    );

    const fs = require("fs");
    const sql = fs.readFileSync(migrationPath, "utf8");

    console.log(
        sql.split("\n")
            .filter(line => line.includes("CREATE INDEX"))
            .join("\n")
    );

    console.log("\nINSPECTION: SUCCESS");

} catch (error) {
    console.error("\nINSPECTION: FAILED");
    console.error(error);
    process.exitCode = 1;

} finally {
    db.close();
}
