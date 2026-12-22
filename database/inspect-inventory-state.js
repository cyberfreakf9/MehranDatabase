const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
    path.join(__dirname, "mehranautos.db"),
    { readonly: true }
);

const queries = [
    ["Products", "SELECT COUNT(*) AS total FROM products"],
    ["Variants", "SELECT COUNT(*) AS total FROM product_variants"],
    ["Inventory records", "SELECT COUNT(*) AS total FROM inventory"],
    ["Stock movements", "SELECT COUNT(*) AS total FROM stock_movements"],
    ["Products with cost", "SELECT COUNT(*) AS total FROM products WHERE cost_price_paisa IS NOT NULL"],
    ["Products without cost", "SELECT COUNT(*) AS total FROM products WHERE cost_price_paisa IS NULL"],
    ["Inventory with stock", "SELECT COUNT(*) AS total FROM inventory WHERE quantity > 0"]
];

for (const [label, sql] of queries) {
    const result = db.prepare(sql).get();
    console.log(`${label}: ${result.total}`);
}

console.log("\nInventory records with stock:");
console.table(
    db.prepare(`
        SELECT
            id,
            product_id,
            variant_id,
            quantity,
            reserved_quantity
        FROM inventory
        WHERE quantity > 0
        ORDER BY id
        LIMIT 20
    `).all()
);

db.close();
