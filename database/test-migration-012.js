
const Database = require("better-sqlite3");
const fs = require("node:fs");
const path = require("node:path");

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
    console.error(`  ${error.message}`);
    failed++;
  }
}

function expectError(callback) {
  let rejected = false;

  try {
    callback();
  } catch {
    rejected = true;
  }

  if (!rejected) {
    throw new Error("Expected database operation to fail.");
  }
}

try {
  // Enable foreign key constraints.
  db.pragma("foreign_keys = ON");

  // Create a minimal users table for foreign-key testing.
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY
    );

    INSERT INTO users (id) VALUES (1);
  `);

  // Load migration SQL.
  const migrationPath = path.join(
    __dirname,
    "migrations",
    "012_store_settings_and_configuration.sql"
  );

  const migrationSQL = fs.readFileSync(
    migrationPath,
    "utf8"
  );

  // Execute migration.
  db.exec(migrationSQL);

  console.log("MIGRATION SQL: SUCCESS");

  // 1. Table creation.
  test("Store settings table created", () => {
    const table = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
      AND name = 'store_settings'
    `).get();

    if (!table) {
      throw new Error("Table not found.");
    }
  });

  // 2. Valid string setting.
  test("Valid string setting insertion", () => {
    db.prepare(`
      INSERT INTO store_settings
      (setting_key, setting_value, value_type, setting_group)
      VALUES (?, ?, ?, ?)
    `).run(
      "store.name",
      JSON.stringify("Mehran Autos"),
      "string",
      "store"
    );
  });

  // 3. Valid number setting.
  test("Valid number setting insertion", () => {
    db.prepare(`
      INSERT INTO store_settings
      (setting_key, setting_value, value_type, setting_group)
      VALUES (?, ?, ?, ?)
    `).run(
      "regional.decimal_places",
      "2",
      "number",
      "regional"
    );
  });

  // 4. Valid boolean setting.
  test("Valid boolean setting insertion", () => {
    db.prepare(`
      INSERT INTO store_settings
      (setting_key, setting_value, value_type, setting_group)
      VALUES (?, ?, ?, ?)
    `).run(
      "system.maintenance_mode",
      "false",
      "boolean",
      "system"
    );
  });

  // 5. Valid JSON object setting.
  test("Valid JSON object setting insertion", () => {
    db.prepare(`
      INSERT INTO store_settings
      (setting_key, setting_value, value_type, setting_group)
      VALUES (?, ?, ?, ?)
    `).run(
      "store.contact",
      JSON.stringify({
        email: "info@example.com"
      }),
      "json",
      "store"
    );
  });

  // 6. Empty setting key.
  test("Empty setting key rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "",
        '"test"',
        "string",
        "store"
      );
    });
  });

  // 7. Duplicate setting key.
  test("Duplicate setting key rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "store.name",
        '"Another Store"',
        "string",
        "store"
      );
    });
  });

  // 8. Invalid JSON.
  test("Invalid JSON rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "test.invalid",
        "not-json",
        "string",
        "store"
      );
    });
  });

  // 9. Invalid value type.
  test("Invalid value type rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "test.type",
        '"hello"',
        "date",
        "store"
      );
    });
  });

  // 10. String type validation.
  test("Mismatched string value rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "test.string",
        "123",
        "string",
        "store"
      );
    });
  });

  // 11. Number type validation.
  test("Mismatched number value rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "test.number",
        '"123"',
        "number",
        "store"
      );
    });
  });

  // 12. Boolean type validation.
  test("Mismatched boolean value rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "test.boolean",
        '"true"',
        "boolean",
        "store"
      );
    });
  });

  // 13. JSON type validation.
  test("Mismatched JSON value rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "test.json",
        '"hello"',
        "json",
        "store"
      );
    });
  });

  // 14. Empty setting group.
  test("Empty setting group rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group)
        VALUES (?, ?, ?, ?)
      `).run(
        "test.group",
        '"test"',
        "string",
        ""
      );
    });
  });

  // 15. Invalid public visibility.
  test("Invalid public visibility rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group, is_public)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        "test.public",
        '"test"',
        "string",
        "store",
        2
      );
    });
  });

  // 16. Valid user reference.
  test("Valid user reference accepted", () => {
    db.prepare(`
      INSERT INTO store_settings
      (setting_key, setting_value, value_type, setting_group, updated_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(
      "store.description",
      '"Auto spare parts"',
      "string",
      "store",
      1
    );
  });

  // 17. Invalid user reference.
  test("Nonexistent user reference rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO store_settings
        (setting_key, setting_value, value_type, setting_group, updated_by)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        "store.phone",
        '"03000000000"',
        "string",
        "store",
        999
      );
    });
  });

  // 18. User deletion restriction.
  test("Referenced user deletion restricted", () => {
    expectError(() => {
      db.prepare(
        "DELETE FROM users WHERE id = 1"
      ).run();
    });
  });

  // 19. Index validation.
  test("All required indexes created", () => {
    const indexes = db.prepare(`
      SELECT name, sql
      FROM sqlite_master
      WHERE type = 'index'
      AND tbl_name = 'store_settings'
    `).all();

    const indexNames = indexes.map(
      index => index.name
    );

    const required = [
      "idx_store_settings_group",
      "idx_store_settings_public"
    ];

    for (const name of required) {
      if (!indexNames.includes(name)) {
        throw new Error(`Missing index: ${name}`);
      }
    }

    // UNIQUE constraint automatically creates
    // a SQLite autoindex with SQL = NULL.
    const uniqueIndex = indexes.some(index => {
      if (
        index.sql &&
        index.sql.toUpperCase().includes("UNIQUE")
      ) {
        return true;
      }

      const columns = db.prepare(
        `PRAGMA index_info("${index.name}")`
      ).all();

      return (
        index.name.startsWith("sqlite_autoindex_") &&
        columns.length === 1 &&
        columns[0].name === "setting_key"
      );
    });

    if (!uniqueIndex) {
      throw new Error(
        "Unique setting key index missing."
      );
    }

    console.log("  Indexes:", indexNames);
  });

  // 20. Foreign key integrity.
  test("Foreign key integrity", () => {
    const violations = db.pragma(
      "foreign_key_check"
    );

    if (violations.length > 0) {
      throw new Error(
        JSON.stringify(violations)
      );
    }
  });

} catch (error) {
  console.error("MIGRATION TEST SETUP FAILED");
  console.error(error);
  process.exitCode = 1;

} finally {
  console.log("\n================================");
  console.log(
    `TEST RESULTS: ${passed} passed, ${failed} failed`
  );
  console.log("================================");

  db.close();

  if (failed > 0) {
    process.exitCode = 1;
  }
}
