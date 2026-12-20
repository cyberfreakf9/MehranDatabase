
const Database = require("better-sqlite3");

const db = new Database("./database/mehranautos.db", {
  readonly: true,
});

try {
  console.log("REVIEW-RELATED TABLES:");

  const tables = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
      AND (
        name LIKE '%review%'
        OR name LIKE '%rating%'
        OR name LIKE '%vote%'
      )
    ORDER BY name
  `).all();

  console.table(tables);

  const total = db.prepare(`
    SELECT COUNT(*) AS total
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
  `).get();

  console.log("ALL DATABASE TABLES:", total.total);
} finally {
  db.close();
}
