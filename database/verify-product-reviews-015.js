
const Database = require("better-sqlite3");

const db = new Database("./database/mehranautos.db", {
  readonly: true,
});

let failed = 0;

function check(name, condition) {
  if (condition) {
    console.log(`PASS: ${name}`);
  } else {
    failed++;
    console.log(`FAIL: ${name}`);
  }
}

try {
  db.pragma("foreign_keys = ON");

  const expectedTables = [
    "product_reviews",
    "review_images",
    "review_helpful_votes",
    "review_events",
  ];

  console.log("\nREVIEW TABLES:");

  for (const table of expectedTables) {
    const exists = db.prepare(`
      SELECT name FROM sqlite_master
      WHERE type = 'table' AND name = ?
    `).get(table);

    check(`Table ${table} exists`, Boolean(exists));
  }

  console.log("\nREVIEW INDEXES:");

  const indexes = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'index'
      AND name NOT LIKE 'sqlite_%'
      AND (
        name LIKE '%review%'
        OR name LIKE '%vote%'
      )
    ORDER BY name
  `).all();

  console.table(indexes);

  console.log("\nREVIEW TRIGGERS:");

  const triggers = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'trigger'
      AND name LIKE '%review%'
    ORDER BY name
  `).all();

  console.table(triggers);

  const expectedTriggers = [
    "prevent_review_self_vote",
    "prevent_vote_on_unpublished_review",
    "prevent_review_events_update",
    "prevent_review_events_delete",
  ];

  for (const trigger of expectedTriggers) {
    check(
      `Trigger ${trigger} exists`,
      triggers.some(item => item.name === trigger)
    );
  }

  console.log("\nMIGRATION RECORD:");

  const migration = db.prepare(`
    SELECT version, applied_at
    FROM schema_migrations
    WHERE version = ?
  `).get("015_product_reviews_and_ratings");

  console.log(migration);

  check("Migration 015 recorded", Boolean(migration));

  console.log("\nFOREIGN KEY CHECK:");

  const fk = db.pragma("foreign_key_check");

  console.table(fk);

  check("Foreign key check passes", fk.length === 0);

  const total = db.prepare(`
    SELECT COUNT(*) AS total
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
  `).get();

  console.log("\nTOTAL DATABASE TABLES:", total.total);
  check("Total database tables are 58", total.total === 58);

  console.log("\n================================");
  console.log("MIGRATION 015 VERIFICATION");
  console.log("================================");
  console.log("Failed:", failed);

  if (failed === 0) {
    console.log("PRODUCT REVIEWS VERIFICATION: SUCCESS");
  } else {
    console.log("PRODUCT REVIEWS VERIFICATION: FAILED");
    process.exitCode = 1;
  }
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  db.close();
}
