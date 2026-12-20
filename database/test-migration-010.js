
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
    VALUES (1, 'Test Customer');
  `);

  // Load and execute Migration 010 in memory.
  const migrationPath = path.join(
    __dirname,
    "migrations",
    "010_notifications_management.sql"
  );

  const migrationSQL = fs.readFileSync(migrationPath, "utf8");
  db.exec(migrationSQL);

  console.log("\nMIGRATION SQL: SUCCESS");

  // Verify all four tables.
  const expectedTables = [
    "notifications",
    "notification_preferences",
    "notification_deliveries",
    "notification_events"
  ];

  const tables = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
    ORDER BY name
  `).all().map(row => row.name);

  test("All four notification tables created", () => {
    for (const table of expectedTables) {
      if (!tables.includes(table)) {
        throw new Error(`Missing table: ${table}`);
      }
    }
  });

  // Insert a valid notification.
  const notification = db.prepare(`
    INSERT INTO notifications (
      user_id,
      notification_type,
      title,
      message
    )
    VALUES (?, ?, ?, ?)
  `).run(
    1,
    "order_created",
    "Order received",
    "Your order has been received."
  );

  const notificationId = Number(notification.lastInsertRowid);

  test("Valid notification insertion", () => {
    if (!notificationId) throw new Error("Notification was not created.");
  });

  test("Invalid notification type rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notifications (
          user_id, notification_type, title, message
        ) VALUES (1, 'invalid_type', 'Test', 'Test message')
      `).run();
    });
  });

  test("Notification for nonexistent user rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notifications (
          user_id, notification_type, title, message
        ) VALUES (999, 'order_created', 'Test', 'Test message')
      `).run();
    });
  });

  test("Read notification requires read_at", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notifications (
          user_id, notification_type, title, message, is_read
        ) VALUES (1, 'order_created', 'Test', 'Test message', 1)
      `).run();
    });
  });

  test("Valid notification preference insertion", () => {
    db.prepare(`
      INSERT INTO notification_preferences (
        user_id, notification_type, channel
      ) VALUES (1, 'order_created', 'email')
    `).run();
  });

  test("Duplicate notification preference rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notification_preferences (
          user_id, notification_type, channel
        ) VALUES (1, 'order_created', 'email')
      `).run();
    });
  });

  test("Invalid delivery channel rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notification_deliveries (
          notification_id, channel
        ) VALUES (?, 'telegram')
      `).run(notificationId);
    });
  });

  test("Valid delivery insertion", () => {
    db.prepare(`
      INSERT INTO notification_deliveries (
        notification_id, channel
      ) VALUES (?, 'in_app')
    `).run(notificationId);
  });

  test("Duplicate delivery attempt number rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notification_deliveries (
          notification_id, channel, attempt_number
        ) VALUES (?, 'in_app', 1)
      `).run(notificationId);
    });
  });

  test("Delivered status requires delivered_at", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notification_deliveries (
          notification_id, channel, delivery_status
        ) VALUES (?, 'email', 'delivered')
      `).run(notificationId);
    });
  });

  test("Invalid event JSON rejected", () => {
    expectError(() => {
      db.prepare(`
        INSERT INTO notification_events (
          notification_id, event_type, metadata_json
        ) VALUES (?, 'created', '{invalid json}')
      `).run(notificationId);
    });
  });

  test("Valid notification event insertion", () => {
    db.prepare(`
      INSERT INTO notification_events (
        notification_id, event_type, description
      ) VALUES (?, 'created', 'Notification created')
    `).run(notificationId);
  });

  test("Notification event update blocked", () => {
    expectError(() => {
      db.prepare(`
        UPDATE notification_events
        SET description = 'Changed'
        WHERE notification_id = ?
      `).run(notificationId);
    });
  });

  test("Notification event deletion blocked", () => {
    expectError(() => {
      db.prepare(`
        DELETE FROM notification_events
        WHERE notification_id = ?
      `).run(notificationId);
    });
  });

  test("Foreign key integrity", () => {
    const violations = db.pragma("foreign_key_check");

    if (violations.length > 0) {
      throw new Error(JSON.stringify(violations));
    }
  });

  // Verify indexes and triggers.
  const indexes = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'index'
      AND name LIKE 'idx_notification%'
    ORDER BY name
  `).all().map(row => row.name);

  const triggers = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'trigger'
      AND name LIKE 'prevent_notification_events%'
    ORDER BY name
  `).all().map(row => row.name);

  console.log("\nIndexes:", indexes);
  console.log("\nTriggers:", triggers);

  test("All 11 notification indexes created", () => {
    if (indexes.length !== 11) {
      throw new Error(`Expected 11 indexes; found ${indexes.length}.`);
    }
  });

  test("Both immutable event triggers created", () => {
    if (triggers.length !== 2) {
      throw new Error(`Expected 2 triggers; found ${triggers.length}.`);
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
