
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
  let threw = false;

  try {
    callback();
  } catch {
    threw = true;
  }

  if (!threw) {
    throw new Error("Expected operation to fail, but it succeeded.");
  }
}

try {
  db.pragma("foreign_keys = ON");

  // Minimal users table for foreign-key testing.
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY,
      full_name TEXT NOT NULL
    );

    INSERT INTO users (id, full_name)
    VALUES
      (1, 'Test Admin'),
      (2, 'Test Staff');
  `);

  // Load and execute Migration 011.
  const migrationPath = path.join(
    __dirname,
    "migrations",
    "011_admin_activity_and_audit_logs.sql"
  );

  const migrationSQL = fs.readFileSync(migrationPath, "utf8");

  db.exec(migrationSQL);

  console.log("\nMIGRATION SQL: SUCCESS");

  const tables = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name IN ('audit_logs', 'audit_log_changes')
    ORDER BY name
  `).all().map(row => row.name);

  test("Both audit tables created", () => {
    if (
      !tables.includes("audit_logs") ||
      !tables.includes("audit_log_changes")
    ) {
      throw new Error("One or more audit tables are missing.");
    }
  });

  // Valid admin audit record.
  const audit = db.prepare(`
    INSERT INTO audit_logs (
      actor_user_id,
      actor_type,
      action,
      module,
      entity_type,
      entity_id,
      description
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    1,
    "admin",
    "product_created",
    "products",
    "product",
    25,
    "Admin created a product."
  );

  const auditId = Number(audit.lastInsertRowid);

  test("Valid admin audit insertion", () => {
    if (!auditId) throw new Error("Audit record was not created.");
  });

  test("Valid system audit insertion", () => {
    db.prepare(`
      INSERT INTO audit_logs (
        actor_type,
        action,
        module,
        description
      )
      VALUES ('system', 'backup_created', 'system', 'Backup created')
    `).run();
  });

  test("System audit cannot have a user actor", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_logs (
          actor_user_id,
          actor_type,
          action,
          module
        )
        VALUES (1, 'system', 'backup_created', 'system')
      `).run();
    });
  });

  test("Invalid actor type rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_logs (
          actor_type, action, module
        )
        VALUES ('customer', 'test_action', 'test')
      `).run();
    });
  });

  test("Invalid severity rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_logs (
          actor_type, action, module, severity
        )
        VALUES ('admin', 'test_action', 'test', 'unknown')
      `).run();
    });
  });

  test("Audit for nonexistent actor rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_logs (
          actor_user_id, actor_type, action, module
        )
        VALUES (999, 'admin', 'test_action', 'test')
      `).run();
    });
  });

  test("Invalid audit metadata JSON rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_logs (
          actor_type, action, module, metadata_json
        )
        VALUES ('admin', 'test_action', 'test', '{invalid}')
      `).run();
    });
  });

  test("Incomplete entity reference rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_logs (
          actor_type, action, module, entity_type
        )
        VALUES ('admin', 'test_action', 'test', 'product')
      `).run();
    });
  });

  test("Valid audit field change insertion", () => {
    db.prepare(`
      INSERT INTO audit_log_changes (
        audit_log_id,
        field_name,
        old_value,
        new_value,
        value_type
      )
      VALUES (?, 'price', '500000', '550000', 'number')
    `).run(auditId);
  });

  test("Invalid field value type rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_log_changes (
          audit_log_id, field_name, value_type
        )
        VALUES (?, 'price', 'currency')
      `).run(auditId);
    });
  });

  test("Audit change for nonexistent audit rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO audit_log_changes (
          audit_log_id, field_name, value_type
        )
        VALUES (999, 'price', 'number')
      `).run();
    });
  });

  test("Audit log update blocked", () => {
    expectError(() => {
      db.prepare(`
        UPDATE audit_logs
        SET description = 'Changed'
        WHERE id = ?
      `).run(auditId);
    });
  });

  test("Audit log deletion blocked", () => {
    expectError(() => {
      db.prepare(`
        DELETE FROM audit_logs WHERE id = ?
      `).run(auditId);
    });
  });

  test("Audit change update blocked", () => {
    expectError(() => {
      db.prepare(`
        UPDATE audit_log_changes
        SET new_value = '600000'
        WHERE audit_log_id = ?
      `).run(auditId);
    });
  });

  test("Audit change deletion blocked", () => {
    expectError(() => {
      db.prepare(`
        DELETE FROM audit_log_changes
        WHERE audit_log_id = ?
      `).run(auditId);
    });
  });

  test("Foreign key integrity", () => {
    const violations = db.pragma("foreign_key_check");

    if (violations.length > 0) {
      throw new Error(JSON.stringify(violations));
    }
  });

  const indexes = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'index'
      AND name LIKE 'idx_audit%'
    ORDER BY name
  `).all().map(row => row.name);

  const triggers = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'trigger'
      AND name LIKE 'prevent_audit%'
    ORDER BY name
  `).all().map(row => row.name);

  console.log("\nINDEXES:", indexes);
  console.log("\nTRIGGERS:", triggers);

  test("All 9 audit indexes created", () => {
    if (indexes.length !== 9) {
      throw new Error(`Expected 9 indexes; found ${indexes.length}.`);
    }
  });

  test("All 4 immutable audit triggers created", () => {
    if (triggers.length !== 4) {
      throw new Error(`Expected 4 triggers; found ${triggers.length}.`);
    }
  });

  console.log("\n================================");
  console.log(`TEST RESULTS: ${passed} passed, ${failed} failed`);
  console.log("================================");

  if (failed > 0) {
    process.exitCode = 1;
  }
} catch (error) {
  console.error("\nMIGRATION TEST ERROR:", error.message);
  process.exitCode = 1;
} finally {
  db.close();
}
