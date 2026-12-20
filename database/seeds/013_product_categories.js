
const Database = require("better-sqlite3");
const path = require("node:path");

const dbPath = path.join(__dirname, "..", "mehranautos.db");
const db = new Database(dbPath);

db.pragma("foreign_keys = ON");

const categories = [
  {
    name: "Engine & Mechanical Parts",
    slug: "engine-mechanical-parts",
    description: "Engine components and mechanical replacement parts.",
    children: [
      ["Engine Components", "engine-components"],
      ["Pistons & Rings", "pistons-rings"],
      ["Gaskets & Seals", "gaskets-seals"],
      ["Belts & Tensioners", "belts-tensioners"],
      ["Engine Mounts", "engine-mounts"]
    ]
  },
  {
    name: "Electrical & Electronics",
    slug: "electrical-electronics",
    description: "Automotive electrical and electronic components.",
    children: [
      ["Batteries", "batteries"],
      ["Alternators", "alternators"],
      ["Starter Motors", "starter-motors"],
      ["Sensors", "sensors"],
      ["Ignition Components", "ignition-components"]
    ]
  },
  {
    name: "Filters",
    slug: "filters",
    description: "Automotive filters for engine and cabin systems.",
    children: [
      ["Oil Filters", "oil-filters"],
      ["Air Filters", "air-filters"],
      ["Fuel Filters", "fuel-filters"],
      ["Cabin Filters", "cabin-filters"]
    ]
  },
  {
    name: "Oils & Fluids",
    slug: "oils-fluids",
    description: "Automotive oils, lubricants and operating fluids.",
    children: [
      ["Engine Oil", "engine-oil"],
      ["Gear Oil", "gear-oil"],
      ["Brake Fluid", "brake-fluid"],
      ["Coolant", "coolant"],
      ["Transmission Fluid", "transmission-fluid"]
    ]
  },
  {
    name: "Brakes & Suspension",
    slug: "brakes-suspension",
    description: "Brake system and suspension replacement parts.",
    children: [
      ["Brake Pads", "brake-pads"],
      ["Brake Discs", "brake-discs"],
      ["Shock Absorbers", "shock-absorbers"],
      ["Suspension Components", "suspension-components"],
      ["Brake Components", "brake-components"]
    ]
  },
  {
    name: "Cooling & Radiator",
    slug: "cooling-radiator",
    description: "Engine cooling and radiator system components.",
    children: [
      ["Radiators", "radiators"],
      ["Radiator Fans", "radiator-fans"],
      ["Thermostats", "thermostats"],
      ["Water Pumps", "water-pumps"]
    ]
  },
  {
    name: "Exterior & Interior Accessories",
    slug: "exterior-interior-accessories",
    description: "Interior and exterior automotive accessories.",
    children: [
      ["Lights", "lights"],
      ["Mirrors", "mirrors"],
      ["Wipers", "wipers"],
      ["Seat Covers", "seat-covers"],
      ["Floor Mats", "floor-mats"]
    ]
  },
  {
    name: "Car Care & Cleaning",
    slug: "car-care-cleaning",
    description: "Automotive cleaning and car care products.",
    children: [
      ["Car Shampoo", "car-shampoo"],
      ["Polish & Wax", "polish-wax"],
      ["Cleaning Products", "cleaning-products"],
      ["Microfiber Cloths", "microfiber-cloths"]
    ]
  }
];

try {
  const insertCategory = db.prepare(`
    INSERT OR IGNORE INTO categories (
      parent_id,
      name,
      slug,
      description,
      sort_order,
      status
    )
    VALUES (?, ?, ?, ?, ?, 'active')
  `);

  const findCategory = db.prepare(`
    SELECT id
    FROM categories
    WHERE slug = ?
  `);

  const seedCategories = db.transaction(() => {
    let insertedParents = 0;
    let skippedParents = 0;
    let insertedChildren = 0;
    let skippedChildren = 0;

    for (let i = 0; i < categories.length; i++) {
      const parent = categories[i];

      const parentResult = insertCategory.run(
        null,
        parent.name,
        parent.slug,
        parent.description,
        (i + 1) * 10
      );

      if (parentResult.changes === 1) {
        insertedParents++;
      } else {
        skippedParents++;
      }

      const parentRecord = findCategory.get(parent.slug);

      if (!parentRecord) {
        throw new Error(
          `Parent category not found: ${parent.slug}`
        );
      }

      for (let j = 0; j < parent.children.length; j++) {
        const [name, slug] = parent.children[j];

        const childResult = insertCategory.run(
          parentRecord.id,
          name,
          slug,
          `${name} products and replacement parts.`,
          (j + 1) * 10
        );

        if (childResult.changes === 1) {
          insertedChildren++;
        } else {
          skippedChildren++;
        }
      }
    }

    return {
      insertedParents,
      skippedParents,
      insertedChildren,
      skippedChildren
    };
  });

  const result = seedCategories();

  console.log("\nPRODUCT CATEGORIES SEED: SUCCESS");
  console.log("Main categories defined:", categories.length);
  console.log(
    "Subcategories defined:",
    categories.reduce(
      (total, parent) => total + parent.children.length,
      0
    )
  );

  console.log("Main categories inserted:", result.insertedParents);
  console.log("Main categories skipped:", result.skippedParents);
  console.log("Subcategories inserted:", result.insertedChildren);
  console.log("Subcategories skipped:", result.skippedChildren);

  console.log(
    "Total new categories:",
    result.insertedParents + result.insertedChildren
  );

} catch (error) {
  console.error("\nPRODUCT CATEGORIES SEED: FAILED");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
