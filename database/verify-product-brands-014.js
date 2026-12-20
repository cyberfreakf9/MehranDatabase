
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "mehranautos.db");
const db = new Database(dbPath);

try {
  const brands = db.prepare(`
    SELECT
      id,
      name,
      slug,
      description,
      website_url,
      status
    FROM brands
    ORDER BY name
  `).all();

  console.log("\nPRODUCT BRANDS:");
  console.table(brands);

  console.log("\nTOTAL BRANDS:", brands.length);

  const activeCount = db.prepare(`
    SELECT COUNT(*) AS total
    FROM brands
    WHERE status = 'active'
  `).get();

  console.log("ACTIVE BRANDS:", activeCount.total);

  const duplicateSlugs = db.prepare(`
    SELECT slug, COUNT(*) AS total
    FROM brands
    GROUP BY slug
    HAVING COUNT(*) > 1
  `).all();

  console.log("\nDUPLICATE SLUGS:");
  console.log(duplicateSlugs);

  const invalidWebsites = brands.filter(brand => {
    if (brand.website_url === null) {
      return false;
    }

    try {
      const url = new URL(brand.website_url);
      return !["http:", "https:"].includes(url.protocol);
    } catch {
      return true;
    }
  });

  console.log("\nINVALID WEBSITE URLS:");
  console.log(invalidWebsites);

  if (
    brands.length !== 25 ||
    activeCount.total !== 25 ||
    duplicateSlugs.length !== 0 ||
    invalidWebsites.length !== 0
  ) {
    throw new Error("Brand verification failed.");
  }

  console.log("\nPRODUCT BRANDS VERIFICATION: SUCCESS");

} catch (error) {
  console.error("\nVERIFICATION FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
