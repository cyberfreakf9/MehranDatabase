
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "mehranautos.db");
const db = new Database(dbPath);

try {
  const parents = db.prepare(`
    SELECT id, name, slug, status
    FROM categories
    WHERE parent_id IS NULL
      AND deleted_at IS NULL
    ORDER BY sort_order, name
  `).all();

  console.log("\nMAIN CATEGORIES:");
  console.table(parents);

  const children = db.prepare(`
    SELECT
      child.id,
      parent.name AS parent_category,
      child.name AS subcategory,
      child.slug,
      child.status
    FROM categories child
    JOIN categories parent
      ON parent.id = child.parent_id
    WHERE child.deleted_at IS NULL
      AND parent.deleted_at IS NULL
    ORDER BY parent.sort_order, child.sort_order
  `).all();

  console.log("\nSUBCATEGORIES:");
  console.table(children);

  const counts = db.prepare(`
    SELECT
      COUNT(*) AS total_categories,
      SUM(CASE WHEN parent_id IS NULL THEN 1 ELSE 0 END)
        AS main_categories,
      SUM(CASE WHEN parent_id IS NOT NULL THEN 1 ELSE 0 END)
        AS subcategories
    FROM categories
    WHERE deleted_at IS NULL
  `).get();

  console.log("\nCATEGORY COUNTS:");
  console.table([counts]);

  const foreignKeyErrors = db.pragma("foreign_key_check");

  console.log("\nFOREIGN KEY CHECK:");
  console.log(foreignKeyErrors);

  const duplicateSlugs = db.prepare(`
    SELECT slug, COUNT(*) AS total
    FROM categories
    GROUP BY slug
    HAVING COUNT(*) > 1
  `).all();

  console.log("\nDUPLICATE SLUGS:");
  console.log(duplicateSlugs);

  if (
    counts.total_categories !== 45 ||
    counts.main_categories !== 8 ||
    counts.subcategories !== 37 ||
    foreignKeyErrors.length !== 0 ||
    duplicateSlugs.length !== 0
  ) {
    throw new Error("Category verification failed.");
  }

  console.log("\nCATEGORY VERIFICATION: SUCCESS");

} catch (error) {
  console.error("\nVERIFICATION FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
