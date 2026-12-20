
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const db = new Database(":memory:");

let passed = 0;
let failed = 0;

function test(name, callback) {
  try {
    callback();
    console.log(`PASS: ${name}`);
    passed++;
  } catch (error) {
    console.error(`FAIL: ${name}`);
    console.error(`      ${error.message}`);
    failed++;
  }
}

function expectError(callback) {
  let threw = false;

  try {
    callback();
  } catch {
    threw = true;
  }

  if (!threw) {
    throw new Error("Expected an error, but no error occurred.");
  }
}

try {
  db.pragma("foreign_keys = ON");

  // Minimal parent table for isolated migration testing.
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      full_name TEXT NOT NULL
    );

    INSERT INTO users (id, full_name)
    VALUES
      (1, 'Customer One'),
      (2, 'Customer Two');
  `);

  const migrationPath = path.join(
    __dirname,
    "migrations",
    "017_customer_address_book.sql"
  );

  const migrationSQL = fs.readFileSync(migrationPath, "utf8");

  db.exec(migrationSQL);

  console.log("\nMIGRATION 017 SQL: SUCCESS\n");

  const insertAddress = db.prepare(`
    INSERT INTO user_addresses (
      user_id,
      label,
      full_name,
      phone,
      address_line_1,
      city,
      is_default
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  test("Table user_addresses exists", () => {
    const result = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name = 'user_addresses'
    `).get();

    if (!result) throw new Error("Table not found");
  });

  test("Valid default address accepted", () => {
    insertAddress.run(
      1, "Home", "Customer One", "03001234567",
      "House 123", "Karachi", 1
    );
  });

  test("Multiple addresses for same customer accepted", () => {
    insertAddress.run(
      1, "Office", "Customer One", "03001234567",
      "Office Building", "Karachi", 0
    );

    const count = db.prepare(`
      SELECT COUNT(*) AS count
      FROM user_addresses
      WHERE user_id = 1
    `).get().count;

    if (count !== 2) throw new Error("Expected two addresses");
  });

  test("Same address label can be used by different customers", () => {
    insertAddress.run(
      2, "Home", "Customer Two", "03009999999",
      "House 456", "Lahore", 1
    );
  });

  test("Second active default address rejected", () => {
    expectError(() => {
      insertAddress.run(
        1, "Shop", "Customer One", "03001234567",
        "Shop Address", "Karachi", 1
      );
    });
  });

  test("Different customer can have their own default", () => {
    const defaults = db.prepare(`
      SELECT COUNT(*) AS count
      FROM user_addresses
      WHERE user_id = 2
        AND is_default = 1
    `).get().count;

    if (defaults !== 1) throw new Error("Default address missing");
  });

  test("Invalid is_default value rejected", () => {
    expectError(() => {
      insertAddress.run(
        1, "Invalid", "Customer One", "03001234567",
        "Address", "Karachi", 2
      );
    });
  });

  test("Empty label rejected", () => {
    expectError(() => {
      insertAddress.run(
        1, "   ", "Customer One", "03001234567",
        "Address", "Karachi", 0
      );
    });
  });

  test("Empty recipient name rejected", () => {
    expectError(() => {
      insertAddress.run(
        1, "Home", "   ", "03001234567",
        "Address", "Karachi", 0
      );
    });
  });

  test("Empty phone rejected", () => {
    expectError(() => {
      insertAddress.run(
        1, "Home", "Customer One", "   ",
        "Address", "Karachi", 0
      );
    });
  });

  test("Empty address line rejected", () => {
    expectError(() => {
      insertAddress.run(
        1, "Home", "Customer One", "03001234567",
        "   ", "Karachi", 0
      );
    });
  });

  test("Empty city rejected", () => {
    expectError(() => {
      insertAddress.run(
        1, "Home", "Customer One", "03001234567",
        "Address", "   ", 0
      );
    });
  });

  test("Empty country rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO user_addresses (
          user_id, label, full_name, phone,
          address_line_1, city, country
        )
        VALUES (1, 'Test', 'Customer One', '03001234567',
                'Address', 'Karachi', '   ')
      `).run();
    });
  });

  test("Nonexistent customer rejected", () => {
    expectError(() => {
      insertAddress.run(
        999, "Home", "Unknown", "03001234567",
        "Address", "Karachi", 0
      );
    });
  });

  test("Country defaults to Pakistan", () => {
    const address = db.prepare(`
      SELECT country
      FROM user_addresses
      WHERE user_id = 1
        AND label = 'Home'
    `).get();

    if (address.country !== "Pakistan") {
      throw new Error("Incorrect default country");
    }
  });

  test("Default address can be changed", () => {
    db.prepare(`
      UPDATE user_addresses
      SET is_default = 0
      WHERE user_id = 1
        AND label = 'Home'
    `).run();

    db.prepare(`
      UPDATE user_addresses
      SET is_default = 1
      WHERE user_id = 1
        AND label = 'Office'
    `).run();

    const address = db.prepare(`
      SELECT label
      FROM user_addresses
      WHERE user_id = 1
        AND is_default = 1
        AND deleted_at IS NULL
    `).get();

    if (address.label !== "Office") {
      throw new Error("Default address was not changed");
    }
  });

  test("Soft-deleted default does not block a new default", () => {
    db.prepare(`
      UPDATE user_addresses
      SET deleted_at = CURRENT_TIMESTAMP
      WHERE user_id = 1
        AND label = 'Office'
    `).run();

    db.prepare(`
      INSERT INTO user_addresses (
        user_id, label, full_name, phone,
        address_line_1, city, is_default
      )
      VALUES (
        1, 'Shop', 'Customer One', '03001234567',
        'Shop Address', 'Karachi', 1
      )
    `).run();

    const count = db.prepare(`
      SELECT COUNT(*) AS count
      FROM user_addresses
      WHERE user_id = 1
        AND is_default = 1
        AND deleted_at IS NULL
    `).get().count;

    if (count !== 1) throw new Error("Expected one active default");
  });

  test("Default timestamps are created automatically", () => {
    const address = db.prepare(`
      SELECT created_at, updated_at
      FROM user_addresses
      WHERE user_id = 1
        AND label = 'Shop'
    `).get();

    if (!address.created_at || !address.updated_at) {
      throw new Error("Timestamps missing");
    }
  });

  test("Foreign key check is clean", () => {
    const violations = db.pragma("foreign_key_check");

    if (violations.length > 0) {
      throw new Error(JSON.stringify(violations));
    }
  });

  console.log("\n==================================");
  console.log(`TOTAL PASSED: ${passed}`);
  console.log(`TOTAL FAILED: ${failed}`);
  console.log("==================================");

  if (failed > 0) {
    process.exitCode = 1;
  } else {
    console.log("\nMIGRATION 017 TESTS: SUCCESS");
  }
} catch (error) {
  console.error("\nMIGRATION TEST SETUP FAILED:");
  console.error(error);
  process.exitCode = 1;
} finally {
  db.close();
}
