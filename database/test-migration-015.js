
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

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
    console.log(`FAIL: ${name}`);
    console.log(`      ${error.message}`);
  }
}

function expectFailure(name, callback) {
  test(name, () => {
    let rejected = false;

    try {
      callback();
    } catch {
      rejected = true;
    }

    if (!rejected) {
      throw new Error("Expected the database to reject this operation");
    }
  });
}

try {
  db.pragma("foreign_keys = ON");

  // Minimal parent tables for isolated migration testing.
  db.exec(`
    CREATE TABLE users (
      id INTEGER PRIMARY KEY AUTOINCREMENT
    );

    CREATE TABLE products (
      id INTEGER PRIMARY KEY AUTOINCREMENT
    );
  `);

  db.prepare("INSERT INTO users (id) VALUES (?)").run(1);
  db.prepare("INSERT INTO users (id) VALUES (?)").run(2);
  db.prepare("INSERT INTO users (id) VALUES (?)").run(3);

  db.prepare("INSERT INTO products (id) VALUES (?)").run(1);
  db.prepare("INSERT INTO products (id) VALUES (?)").run(2);

  // Load and execute Migration 015.
  const migrationPath = path.join(
    __dirname,
    "migrations",
    "015_product_reviews_and_ratings.sql"
  );

  const migrationSQL = fs.readFileSync(migrationPath, "utf8");

  db.exec(migrationSQL);

  console.log("\nMIGRATION 015 SQL: SUCCESS\n");

  // ----------------------------------------------------------
  // TABLE CREATION
  // ----------------------------------------------------------

  const expectedTables = [
    "product_reviews",
    "review_images",
    "review_helpful_votes",
    "review_events",
  ];

  for (const table of expectedTables) {
    test(`Table ${table} exists`, () => {
      const result = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
      `).get(table);

      if (!result) {
        throw new Error("Table not found");
      }
    });
  }

  // ----------------------------------------------------------
  // PRODUCT REVIEWS
  // ----------------------------------------------------------

  const insertReview = db.prepare(`
    INSERT INTO product_reviews (
      product_id,
      user_id,
      rating,
      title,
      review_text
    )
    VALUES (?, ?, ?, ?, ?)
  `);

  let review1;
  let review2;

  test("Valid pending review", () => {
    review1 = insertReview.run(
      1, 1, 5, "Excellent product", "Very good quality."
    ).lastInsertRowid;
  });

  expectFailure("Rating below 1 rejected", () => {
    insertReview.run(1, 2, 0, null, null);
  });

  expectFailure("Rating above 5 rejected", () => {
    insertReview.run(1, 2, 6, null, null);
  });

  expectFailure("Invalid review status rejected", () => {
    db.prepare(`
      INSERT INTO product_reviews (
        product_id, user_id, rating, status
      )
      VALUES (2, 2, 5, 'published')
    `).run();
  });

  expectFailure("Duplicate customer/product review rejected", () => {
    insertReview.run(1, 1, 4, "Another review", "Duplicate");
  });

  test("Same customer can review a different product", () => {
    insertReview.run(2, 1, 4, "Another product", "Good.");
  });

  expectFailure("Approved review requires approval details", () => {
    db.prepare(`
      INSERT INTO product_reviews (
        product_id, user_id, rating, status
      )
      VALUES (1, 2, 5, 'approved')
    `).run();
  });

  test("Valid approved review with administrator", () => {
    review2 = db.prepare(`
      INSERT INTO product_reviews (
        product_id,
        user_id,
        rating,
        status,
        approved_at,
        approved_by
      )
      VALUES (1, 3, 5, 'approved', CURRENT_TIMESTAMP, 2)
    `).run().lastInsertRowid;
  });

  expectFailure("Nonexistent product rejected", () => {
    insertReview.run(999, 2, 5, null, null);
  });

  expectFailure("Nonexistent customer rejected", () => {
    insertReview.run(2, 999, 5, null, null);
  });

  expectFailure("Nonexistent approving administrator rejected", () => {
    db.prepare(`
      INSERT INTO product_reviews (
        product_id,
        user_id,
        rating,
        status,
        approved_at,
        approved_by
      )
      VALUES (2, 2, 5, 'approved', CURRENT_TIMESTAMP, 999)
    `).run();
  });

  // ----------------------------------------------------------
  // REVIEW IMAGES
  // ----------------------------------------------------------

  const insertImage = db.prepare(`
    INSERT INTO review_images (
      review_id,
      image_path,
      original_filename,
      mime_type,
      file_size_bytes,
      sort_order
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  test("Valid review image", () => {
    insertImage.run(
      review1,
      "reviews/test-image-1.jpg",
      "product.jpg",
      "image/jpeg",
      150000,
      0
    );
  });

  test("Multiple images for one review", () => {
    insertImage.run(
      review1,
      "reviews/test-image-2.png",
      "product-2.png",
      "image/png",
      200000,
      1
    );
  });

  expectFailure("Invalid image MIME type rejected", () => {
    insertImage.run(
      review1,
      "reviews/test-image.gif",
      "product.gif",
      "image/gif",
      100000,
      2
    );
  });

  expectFailure("Zero-byte image rejected", () => {
    insertImage.run(
      review1,
      "reviews/empty.jpg",
      "empty.jpg",
      "image/jpeg",
      0,
      3
    );
  });

  expectFailure("Duplicate image path rejected", () => {
    insertImage.run(
      review1,
      "reviews/test-image-1.jpg",
      "duplicate.jpg",
      "image/jpeg",
      100000,
      4
    );
  });

  expectFailure("Image for nonexistent review rejected", () => {
    insertImage.run(
      999,
      "reviews/invalid.jpg",
      "invalid.jpg",
      "image/jpeg",
      100000,
      0
    );
  });

  // ----------------------------------------------------------
  // HELPFUL VOTES
  // ----------------------------------------------------------

  const insertVote = db.prepare(`
    INSERT INTO review_helpful_votes (review_id, user_id)
    VALUES (?, ?)
  `);

  test("Customer can vote on approved review", () => {
    insertVote.run(review2, 1);
  });

  expectFailure("Duplicate helpful vote rejected", () => {
    insertVote.run(review2, 1);
  });

  expectFailure("Self-voting rejected", () => {
    insertVote.run(review2, 3);
  });

  expectFailure("Voting on pending review rejected", () => {
    insertVote.run(review1, 3);
  });

  expectFailure("Vote from nonexistent customer rejected", () => {
    insertVote.run(review2, 999);
  });

  expectFailure("Vote on nonexistent review rejected", () => {
    insertVote.run(999, 1);
  });

  // ----------------------------------------------------------
  // REVIEW EVENTS
  // ----------------------------------------------------------

  const insertEvent = db.prepare(`
    INSERT INTO review_events (
      review_id,
      actor_user_id,
      event_type,
      previous_status,
      new_status,
      note
    )
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  let eventId;

  test("Valid review event", () => {
    eventId = insertEvent.run(
      review1,
      1,
      "review_submitted",
      null,
      "pending",
      "Customer submitted review"
    ).lastInsertRowid;
  });

  expectFailure("Invalid event type rejected", () => {
    insertEvent.run(
      review1, 1, "unknown_action", null, "pending", null
    );
  });

  expectFailure("Invalid previous status rejected", () => {
    insertEvent.run(
      review1, 1, "review_edited", "invalid", "pending", null
    );
  });

  expectFailure("Invalid new status rejected", () => {
    insertEvent.run(
      review1, 1, "review_edited", "pending", "invalid", null
    );
  });

  expectFailure("Event for nonexistent review rejected", () => {
    insertEvent.run(
      999, 1, "review_submitted", null, "pending", null
    );
  });

  expectFailure("Event with nonexistent actor rejected", () => {
    insertEvent.run(
      review1, 999, "review_edited", "pending", "pending", null
    );
  });

  expectFailure("Review events cannot be updated", () => {
    db.prepare(`
      UPDATE review_events
      SET note = 'Changed'
      WHERE id = ?
    `).run(eventId);
  });

  expectFailure("Review events cannot be deleted", () => {
    db.prepare(`
      DELETE FROM review_events
      WHERE id = ?
    `).run(eventId);
  });

  // ----------------------------------------------------------
  // FOREIGN KEY INTEGRITY
  // ----------------------------------------------------------

  test("Foreign key check passes", () => {
    const violations = db.pragma("foreign_key_check");

    if (violations.length > 0) {
      throw new Error(JSON.stringify(violations));
    }
  });

  // ----------------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------------

  console.log("\n==================================");
  console.log("MIGRATION 015 TEST SUMMARY");
  console.log("==================================");
  console.log("Passed:", passed);
  console.log("Failed:", failed);
  console.log("Total:", passed + failed);
  console.log("==================================");

  if (failed > 0) {
    process.exitCode = 1;
  } else {
    console.log("\nMIGRATION 015 TESTS: SUCCESS");
  }
} catch (error) {
  console.error("\nMIGRATION 015 TEST SCRIPT ERROR:");
  console.error(error);
  process.exitCode = 1;
} finally {
  db.close();
}
