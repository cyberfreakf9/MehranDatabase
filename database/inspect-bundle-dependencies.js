
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
  path.join(__dirname, "mehranautos.db"),
  { readonly: true }
);

const tables = [
  "products",
  "product_variants",
  "product_images",
  "product_vehicle_compatibility",
  "shopping_carts",
  "shopping_cart_items",
  "orders",
  "order_items",
  "inventory",
  "stock_movements",
  "return_requests",
  "return_items",
  "shipments",
  "shipment_items",
  "invoices",
  "invoice_items",
  "product_reviews",
  "review_images",
  "review_helpful_votes",
  "coupons",
  "coupon_usage"
];

console.log("\n========================================");
console.log("MIGRATION 022 - DEPENDENCY INSPECTION");
console.log("========================================");

for (const table of tables) {
  const exists = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table' AND name = ?
  `).get(table);

  if (!exists) {
    console.log(`\nTABLE NOT FOUND: ${table}`);
    continue;
  }

  console.log(`\n========== ${table} ==========`);

  console.log("\nCOLUMNS:");
  console.table(
    db.prepare(`PRAGMA table_info("${table}")`).all()
  );

  console.log("\nFOREIGN KEYS:");
  console.table(
    db.prepare(`PRAGMA foreign_key_list("${table}")`).all()
  );

  console.log("\nINDEXES:");
  const indexes = db.prepare(
    `PRAGMA index_list("${table}")`
  ).all();

  console.table(indexes);

  for (const index of indexes) {
    console.log(`INDEX DETAILS: ${index.name}`);
    console.table(
      db.prepare(
        `PRAGMA index_info("${index.name}")`
      ).all()
    );
  }
}

db.close();

console.log("\nINSPECTION COMPLETED.");
