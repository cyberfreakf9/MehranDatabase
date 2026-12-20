
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
  path.join(__dirname, "mehranautos.db"),
  { readonly: true }
);

let passed = 0;
let failed = 0;

function check(name, condition) {
  if (condition) {
    console.log(`PASS: ${name}`);
    passed++;
  } else {
    console.log(`FAIL: ${name}`);
    failed++;
  }
}

try {
  console.log("\nUSER ADDRESSES STRUCTURE:");
  const columns = db.pragma("table_info(user_addresses)");
  console.table(columns);

  const columnNames = columns.map(column => column.name);

  const requiredColumns = [
    "id",
    "user_id",
    "label",
    "full_name",
    "phone",
    "address_line_1",
    "address_line_2",
    "landmark",
    "city",
    "state",
    "postal_code",
    "country",
    "is_default",
    "created_at",
    "updated_at",
    "deleted_at"
  ];

  for (const column of requiredColumns) {
    check(`Column exists: ${column}`, columnNames.includes(column));
  }

  console.log("\nINDEXES:");
  const indexes = db.prepare(`
    SELECT name, sql
    FROM sqlite_master
    WHERE type = 'index'
      AND tbl_name = 'user_addresses'
    ORDER BY name
  `).all();

  console.table(indexes);

  check(
    "Default address unique index exists",
    indexes.some(index =>
      index.name === "uq_user_addresses_one_default"
    )
  );

  check(
    "Customer lookup index exists",
    indexes.some(index =>
      index.name === "idx_user_addresses_user"
    )
  );

  check(
    "Active address lookup index exists",
    indexes.some(index =>
      index.name === "idx_user_addresses_active"
    )
  );

  console.log("\nFOREIGN KEYS:");
  const foreignKeys = db.pragma("foreign_key_list(user_addresses)");
  console.table(foreignKeys);

  check(
    "User foreign key exists",
    foreignKeys.some(fk =>
      fk.table === "users" &&
      fk.from === "user_id" &&
      fk.to === "id"
    )
  );

  console.log("\nMIGRATION HISTORY:");
  const migration = db.prepare(`
    SELECT *
    FROM schema_migrations
    WHERE version = ?
  `).get("017_customer_address_book");

  console.table(migration ? [migration] : []);

  check("Migration 017 recorded", Boolean(migration));

  console.log("\nDATABASE INTEGRITY:");
  const violations = db.pragma("foreign_key_check");
  console.table(violations);

  check("Foreign key check is clean", violations.length === 0);

  const tableCount = db.prepare(`
    SELECT COUNT(*) AS count
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
  `).get().count;

  console.log("\nTOTAL TABLES:", tableCount);
  check("Total table count is 61", tableCount === 61);

  console.log("\n==================================");
  console.log(`TOTAL PASSED: ${passed}`);
  console.log(`TOTAL FAILED: ${failed}`);
  console.log("==================================");

  if (failed === 0) {
    console.log("\nCUSTOMER ADDRESS BOOK VERIFICATION: SUCCESS");
  } else {
    process.exitCode = 1;
  }
} catch (error) {
  console.error("VERIFICATION FAILED:", error);
  process.exitCode = 1;
} finally {
  db.close();
}
