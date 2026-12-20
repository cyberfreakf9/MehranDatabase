
const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");

const db = new Database(":memory:");

let passed = 0;
let failed = 0;

function test(name, callback) {
  try {
    callback();
    passed++;
    console.log(`PASS: ${name}`);
  } catch (error) {
    failed++;
    console.error(`FAIL: ${name}`);
    console.error(`  ${error.message}`);
  }
}

function expectError(callback) {
  let thrown = false;

  try {
    callback();
  } catch {
    thrown = true;
  }

  if (!thrown) {
    throw new Error("Expected an error, but no error occurred.");
  }
}

try {
  db.pragma("foreign_keys = ON");

  // Minimal parent tables matching the existing schema.
  db.exec(`
    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL
    );
  `);

  const migrationPath = path.join(
    __dirname,
    "migrations",
    "013_vehicle_compatibility.sql"
  );

  const migrationSQL = fs.readFileSync(
    migrationPath,
    "utf8"
  );

  db.exec(migrationSQL);

  console.log("\nMIGRATION SQL: SUCCESS\n");

  // ----------------------------------------------------------
  // TABLE CREATION
  // ----------------------------------------------------------

  const expectedTables = [
    "vehicle_makes",
    "vehicle_models",
    "vehicle_variants",
    "product_vehicle_compatibility"
  ];

  for (const tableName of expectedTables) {
    test(`${tableName} table exists`, () => {
      const result = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name = ?
      `).get(tableName);

      if (!result) {
        throw new Error("Table not found.");
      }
    });
  }

  // ----------------------------------------------------------
  // TEST DATA
  // ----------------------------------------------------------

  const make = db.prepare(`
    INSERT INTO vehicle_makes (name, slug, country)
    VALUES (?, ?, ?)
  `).run("Toyota", "toyota", "Japan");

  const model = db.prepare(`
    INSERT INTO vehicle_models (
      make_id, name, slug, year_start, year_end
    )
    VALUES (?, ?, ?, ?, ?)
  `).run(make.lastInsertRowid, "Corolla", "corolla", 1980, 2026);

  const variant = db.prepare(`
    INSERT INTO vehicle_variants (
      model_id, name, engine, fuel_type, transmission,
      year_start, year_end
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    model.lastInsertRowid,
    "1.6L Automatic",
    "1.6L",
    "petrol",
    "automatic",
    2018,
    2022
  );

  const product = db.prepare(`
    INSERT INTO products (name)
    VALUES (?)
  `).run("Corolla Oil Filter");

  // ----------------------------------------------------------
  // VALID INSERTIONS
  // ----------------------------------------------------------

  test("Valid vehicle make insertion", () => {
    if (!make.lastInsertRowid) throw new Error("Make insertion failed.");
  });

  test("Valid vehicle model insertion", () => {
    if (!model.lastInsertRowid) throw new Error("Model insertion failed.");
  });

  test("Valid vehicle variant insertion", () => {
    if (!variant.lastInsertRowid) throw new Error("Variant insertion failed.");
  });

  test("Product without compatibility is allowed", () => {
    const anotherProduct = db.prepare(`
      INSERT INTO products (name)
      VALUES (?)
    `).run("Universal Car Shampoo");

    const count = db.prepare(`
      SELECT COUNT(*) AS count
      FROM product_vehicle_compatibility
      WHERE product_id = ?
    `).get(anotherProduct.lastInsertRowid).count;

    if (count !== 0) {
      throw new Error("Product unexpectedly has compatibility records.");
    }
  });

  const insertCompatibility = db.prepare(`
    INSERT INTO product_vehicle_compatibility (
      product_id,
      variant_id,
      year_start,
      year_end,
      fitment_position,
      notes
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  test("Valid product compatibility insertion", () => {
    insertCompatibility.run(
      product.lastInsertRowid,
      variant.lastInsertRowid,
      2018,
      2022,
      "universal",
      "Example compatibility"
    );
  });

  test("Optional compatibility years are allowed", () => {
    const secondProduct = db.prepare(`
      INSERT INTO products (name)
      VALUES (?)
    `).run("Another Oil Filter");

    insertCompatibility.run(
      secondProduct.lastInsertRowid,
      variant.lastInsertRowid,
      null,
      null,
      "engine",
      null
    );
  });

  test("Inactive and archived statuses are allowed", () => {
    db.prepare(`
      UPDATE product_vehicle_compatibility
      SET status = 'inactive'
      WHERE product_id = ?
    `).run(product.lastInsertRowid);

    db.prepare(`
      UPDATE product_vehicle_compatibility
      SET status = 'archived'
      WHERE product_id = ?
    `).run(product.lastInsertRowid);
  });

  // ----------------------------------------------------------
  // INVALID DATA
  // ----------------------------------------------------------

  test("Empty vehicle make name rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO vehicle_makes (name, slug)
        VALUES ('   ', 'invalid')
      `).run();
    });
  });

  test("Duplicate vehicle make name rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO vehicle_makes (name, slug)
        VALUES ('Toyota', 'toyota-duplicate')
      `).run();
    });
  });

  test("Nonexistent vehicle make rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO vehicle_models (make_id, name, slug)
        VALUES (99999, 'Invalid Model', 'invalid-model')
      `).run();
    });
  });

  test("Invalid model year range rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO vehicle_models (
          make_id, name, slug, year_start, year_end
        )
        VALUES (?, 'Invalid Model', 'invalid-model', 2025, 2020)
      `).run(make.lastInsertRowid);
    });
  });

  test("Invalid variant fuel type rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO vehicle_variants (
          model_id, name, fuel_type
        )
        VALUES (?, 'Invalid Variant', 'water')
      `).run(model.lastInsertRowid);
    });
  });

  test("Invalid transmission rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO vehicle_variants (
          model_id, name, transmission
        )
        VALUES (?, 'Invalid Variant', 'unknown')
      `).run(model.lastInsertRowid);
    });
  });

  test("Nonexistent product rejected", () => {
    expectError(() => {
      insertCompatibility.run(
        99999,
        variant.lastInsertRowid,
        null,
        null,
        "universal",
        null
      );
    });
  });

  test("Nonexistent vehicle variant rejected", () => {
    expectError(() => {
      insertCompatibility.run(
        product.lastInsertRowid,
        99999,
        null,
        null,
        "universal",
        null
      );
    });
  });

  test("Invalid compatibility year range rejected", () => {
    expectError(() => {
      insertCompatibility.run(
        product.lastInsertRowid,
        variant.lastInsertRowid,
        2022,
        2018,
        "universal",
        null
      );
    });
  });

  test("Invalid fitment position rejected", () => {
    expectError(() => {
      insertCompatibility.run(
        product.lastInsertRowid,
        variant.lastInsertRowid,
        null,
        null,
        "middle",
        null
      );
    });
  });

  test("Invalid compatibility status rejected", () => {
    expectError(() => {
      db.prepare(`
        UPDATE product_vehicle_compatibility
        SET status = 'deleted'
        WHERE product_id = ?
      `).run(product.lastInsertRowid);
    });
  });

  // ----------------------------------------------------------
  // DUPLICATE PREVENTION
  // ----------------------------------------------------------

  test("Exact duplicate compatibility rejected", () => {
    expectError(() => {
      insertCompatibility.run(
        product.lastInsertRowid,
        variant.lastInsertRowid,
        2018,
        2022,
        "universal",
        "Duplicate"
      );
    });
  });

  test("Duplicate compatibility with NULL years rejected", () => {
    const nullYearProduct = db.prepare(`
      INSERT INTO products (name)
      VALUES (?)
    `).run("Null Year Test Product");

    insertCompatibility.run(
      nullYearProduct.lastInsertRowid,
      variant.lastInsertRowid,
      null,
      null,
      "universal",
      null
    );

    expectError(() => {
      insertCompatibility.run(
        nullYearProduct.lastInsertRowid,
        variant.lastInsertRowid,
        null,
        null,
        "universal",
        null
      );
    });
  });

  // ----------------------------------------------------------
  // FOREIGN KEYS AND INDEXES
  // ----------------------------------------------------------

  test("Referenced vehicle make cannot be deleted", () => {
    expectError(() => {
      db.prepare(`
        DELETE FROM vehicle_makes WHERE id = ?
      `).run(make.lastInsertRowid);
    });
  });

  test("Referenced product cannot be deleted", () => {
    expectError(() => {
      db.prepare(`
        DELETE FROM products WHERE id = ?
      `).run(product.lastInsertRowid);
    });
  });

  test("Foreign key integrity check passes", () => {
    const violations = db.pragma("foreign_key_check");

    if (violations.length > 0) {
      throw new Error(JSON.stringify(violations));
    }
  });

  test("All expected indexes exist", () => {
    const indexes = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'index'
    `).all().map(row => row.name);

    const expected = [
      "idx_vehicle_makes_status",
      "idx_vehicle_models_make_id",
      "idx_vehicle_models_status",
      "idx_vehicle_variants_model_id",
      "idx_vehicle_variants_status",
      "idx_product_vehicle_compatibility_product_id",
      "idx_product_vehicle_compatibility_variant_id",
      "idx_product_vehicle_compatibility_status",
      "uq_product_vehicle_compatibility_exact"
    ];

    for (const name of expected) {
      if (!indexes.includes(name)) {
        throw new Error(`Missing index: ${name}`);
      }
    }
  });

  // ----------------------------------------------------------
  // RESULTS
  // ----------------------------------------------------------

  console.log("\n==================================");
  console.log("MIGRATION 013 TEST RESULTS");
  console.log("==================================");
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log("==================================");

  if (failed > 0) {
    process.exitCode = 1;
  } else {
    console.log("\nALL MIGRATION 013 TESTS PASSED");
  }

} catch (error) {
  console.error("\nMIGRATION TEST FAILED:");
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
