
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "..", "mehranautos.db");
const db = new Database(dbPath);

db.pragma("foreign_keys = ON");

const brands = [
  // AUTOMOTIVE MANUFACTURERS
  {
    name: "Toyota",
    slug: "toyota",
    description: "Japanese automobile manufacturer.",
    website: "https://www.toyota.com/"
  },
  {
    name: "Honda",
    slug: "honda",
    description: "Japanese automobile manufacturer.",
    website: "https://global.honda/"
  },
  {
    name: "Suzuki",
    slug: "suzuki",
    description: "Japanese automobile and motorcycle manufacturer.",
    website: "https://www.globalsuzuki.com/"
  },
  {
    name: "Nissan",
    slug: "nissan",
    description: "Japanese automobile manufacturer.",
    website: "https://www.nissan-global.com/"
  },
  {
    name: "Mitsubishi",
    slug: "mitsubishi",
    description: "Japanese automobile manufacturer.",
    website: "https://www.mitsubishi-motors.com/"
  },
  {
    name: "Hyundai",
    slug: "hyundai",
    description: "South Korean automobile manufacturer.",
    website: "https://www.hyundai.com/"
  },
  {
    name: "Kia",
    slug: "kia",
    description: "South Korean automobile manufacturer.",
    website: "https://www.kia.com/"
  },
  {
    name: "Daihatsu",
    slug: "daihatsu",
    description: "Japanese automobile manufacturer.",
    website: "https://www.daihatsu.com/"
  },

  // AUTOMOTIVE PARTS & COMPONENT BRANDS
  {
    name: "Bosch",
    slug: "bosch",
    description: "Automotive components and technology.",
    website: "https://www.bosch.com/"
  },
  {
    name: "Denso",
    slug: "denso",
    description: "Automotive components and thermal systems.",
    website: "https://www.denso.com/"
  },
  {
    name: "NGK",
    slug: "ngk",
    description: "Spark plugs and ignition products.",
    website: "https://www.ngkntk.com/"
  },
  {
    name: "KYB",
    slug: "kyb",
    description: "Automotive shock absorbers and suspension products.",
    website: "https://www.kyb.com/"
  },
  {
    name: "Gates",
    slug: "gates",
    description: "Automotive belts and fluid power products.",
    website: "https://www.gates.com/"
  },
  {
    name: "Aisin",
    slug: "aisin",
    description: "Automotive drivetrain and component systems.",
    website: "https://www.aisin.com/"
  },
  {
    name: "MANN-FILTER",
    slug: "mann-filter",
    description: "Automotive filtration products.",
    website: "https://www.mann-filter.com/"
  },
  {
    name: "MAHLE",
    slug: "mahle",
    description: "Automotive engine components and filtration.",
    website: "https://www.mahle.com/"
  },

  // LUBRICANTS & OILS
  {
    name: "Mobil",
    slug: "mobil",
    description: "Automotive lubricants and engine oils.",
    website: "https://www.mobil.com/"
  },
  {
    name: "Shell",
    slug: "shell",
    description: "Automotive lubricants and engine oils.",
    website: "https://www.shell.com/"
  },
  {
    name: "Castrol",
    slug: "castrol",
    description: "Automotive lubricants and engine oils.",
    website: "https://www.castrol.com/"
  },
  {
    name: "TotalEnergies",
    slug: "totalenergies",
    description: "Automotive lubricants and energy products.",
    website: "https://totalenergies.com/"
  },
  {
    name: "Liqui Moly",
    slug: "liqui-moly",
    description: "Automotive lubricants and car care products.",
    website: "https://www.liqui-moly.com/"
  },
  {
    name: "ZIC",
    slug: "zic",
    description: "Automotive lubricants and engine oils.",
    website: "https://www.skzic.com/"
  },

  // BATTERY BRANDS
  {
    name: "Exide",
    slug: "exide",
    description: "Automotive batteries and energy storage.",
    website: "https://www.exidegroup.com/"
  },
  {
    name: "GS Yuasa",
    slug: "gs-yuasa",
    description: "Automotive batteries and power solutions.",
    website: "https://www.gs-yuasa.com/"
  },
  {
    name: "Atlas",
    slug: "atlas",
    description: "Automotive batteries.",
    website: null
  }
];

try {
  const insertBrand = db.prepare(`
    INSERT OR IGNORE INTO brands (
      name,
      slug,
      description,
      website_url,
      status
    )
    VALUES (?, ?, ?, ?, 'active')
  `);

  const seedBrands = db.transaction(() => {
    let inserted = 0;
    let skipped = 0;

    for (const brand of brands) {
      const result = insertBrand.run(
        brand.name,
        brand.slug,
        brand.description,
        brand.website
      );

      if (result.changes === 1) {
        inserted++;
      } else {
        skipped++;
      }
    }

    return { inserted, skipped };
  });

  const result = seedBrands();

  console.log("\nPRODUCT BRANDS SEED: SUCCESS");
  console.log("Total brands defined:", brands.length);
  console.log("New brands inserted:", result.inserted);
  console.log("Existing brands skipped:", result.skipped);

} catch (error) {
  console.error("\nPRODUCT BRANDS SEED: FAILED");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
