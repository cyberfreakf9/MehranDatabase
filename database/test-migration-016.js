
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
        console.log(`FAIL: ${name}`);
        console.log(`      ${error.message}`);
        failed++;
    }
}

function expectReject(callback) {
    let rejected = false;

    try {
        callback();
    } catch {
        rejected = true;
    }

    if (!rejected) {
        throw new Error("Expected operation to be rejected");
    }
}

function insertCoupon(data = {}) {
    const defaults = {
        code: "TEST" + Math.random().toString(36).slice(2, 10),
        description: "Test coupon",
        discount_type: "percentage",
        discount_value: 10,
        max_discount_paisa: null,
        minimum_order_paisa: 0,
        usage_limit: null,
        usage_limit_per_customer: null,
        starts_at: "2026-01-01 00:00:00",
        expires_at: null,
        status: "active",
        created_by: 1,
        updated_by: 1
    };

    const coupon = { ...defaults, ...data };

    const result = db.prepare(`
        INSERT INTO coupons (
            code,
            description,
            discount_type,
            discount_value,
            max_discount_paisa,
            minimum_order_paisa,
            usage_limit,
            usage_limit_per_customer,
            starts_at,
            expires_at,
            status,
            created_by,
            updated_by
        )
        VALUES (
            @code,
            @description,
            @discount_type,
            @discount_value,
            @max_discount_paisa,
            @minimum_order_paisa,
            @usage_limit,
            @usage_limit_per_customer,
            @starts_at,
            @expires_at,
            @status,
            @created_by,
            @updated_by
        )
    `).run(coupon);

    return result.lastInsertRowid;
}

function insertUsage(data = {}) {
    return db.prepare(`
        INSERT INTO coupon_usage (
            coupon_id,
            order_id,
            user_id,
            discount_paisa
        )
        VALUES (
            @coupon_id,
            @order_id,
            @user_id,
            @discount_paisa
        )
    `).run({
        coupon_id: 1,
        order_id: 1,
        user_id: 1,
        discount_paisa: 500,
        ...data
    });
}

try {
    // --------------------------------------------------------
    // 1. CREATE MINIMAL DEPENDENCY TABLES
    // --------------------------------------------------------

    db.pragma("foreign_keys = ON");

    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE orders (
            id INTEGER PRIMARY KEY
        );

        INSERT INTO users (id) VALUES (1), (2);

        INSERT INTO orders (id) VALUES (1), (2), (3);
    `);

    // --------------------------------------------------------
    // 2. APPLY MIGRATION 016
    // --------------------------------------------------------

    const migrationPath = path.join(
        __dirname,
        "migrations",
        "016_discounts_and_coupons.sql"
    );

    const migrationSQL = fs.readFileSync(
        migrationPath,
        "utf8"
    );

    db.exec(migrationSQL);

    console.log("\nMIGRATION 016 SQL: SUCCESS\n");

    // --------------------------------------------------------
    // 3. TABLE TESTS
    // --------------------------------------------------------

    test("Table coupons exists", () => {
        const result = db.prepare(`
            SELECT name FROM sqlite_master
            WHERE type = 'table' AND name = 'coupons'
        `).get();

        if (!result) throw new Error("coupons table missing");
    });

    test("Table coupon_usage exists", () => {
        const result = db.prepare(`
            SELECT name FROM sqlite_master
            WHERE type = 'table' AND name = 'coupon_usage'
        `).get();

        if (!result) throw new Error("coupon_usage table missing");
    });

    // --------------------------------------------------------
    // 4. VALID COUPON TESTS
    // --------------------------------------------------------

    test("Valid percentage coupon accepted", () => {
        const id = insertCoupon({
            code: "SAVE10",
            discount_type: "percentage",
            discount_value: 10,
            max_discount_paisa: 5000
        });

        if (!id) throw new Error("Coupon not inserted");
    });

    test("Valid fixed coupon accepted", () => {
        const id = insertCoupon({
            code: "FIXED500",
            discount_type: "fixed",
            discount_value: 50000
        });

        if (!id) throw new Error("Coupon not inserted");
    });

    // --------------------------------------------------------
    // 5. INVALID COUPON TESTS
    // --------------------------------------------------------

    test("Invalid discount type rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADTYPE",
            discount_type: "invalid"
        }));
    });

    test("Zero discount rejected", () => {
        expectReject(() => insertCoupon({
            code: "ZERO",
            discount_value: 0
        }));
    });

    test("Negative discount rejected", () => {
        expectReject(() => insertCoupon({
            code: "NEGATIVE",
            discount_value: -10
        }));
    });

    test("Percentage above 100 rejected", () => {
        expectReject(() => insertCoupon({
            code: "OVER100",
            discount_type: "percentage",
            discount_value: 101
        }));
    });

    test("Invalid coupon status rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADSTATUS",
            status: "expired"
        }));
    });

    test("Duplicate coupon code rejected case-insensitively", () => {
        expectReject(() => insertCoupon({
            code: "save10"
        }));
    });

    test("Empty coupon code rejected", () => {
        expectReject(() => insertCoupon({
            code: "   "
        }));
    });

    test("Negative maximum discount rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADMAX",
            max_discount_paisa: -100
        }));
    });

    test("Maximum discount rejected for fixed coupon", () => {
        expectReject(() => insertCoupon({
            code: "FIXEDMAX",
            discount_type: "fixed",
            discount_value: 500,
            max_discount_paisa: 100
        }));
    });

    test("Negative minimum order rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADMIN",
            minimum_order_paisa: -100
        }));
    });

    test("Zero total usage limit rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADLIMIT",
            usage_limit: 0
        }));
    });

    test("Zero customer usage limit rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADUSERLIMIT",
            usage_limit_per_customer: 0
        }));
    });

    test("Expiry before start date rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADEXPIRY",
            starts_at: "2026-12-31 00:00:00",
            expires_at: "2026-01-01 00:00:00"
        }));
    });

    test("Nonexistent creator rejected", () => {
        expectReject(() => insertCoupon({
            code: "BADCREATOR",
            created_by: 999
        }));
    });

    // --------------------------------------------------------
    // 6. COUPON USAGE TESTS
    // --------------------------------------------------------

    test("Valid coupon usage accepted", () => {
        insertUsage({
            coupon_id: 1,
            order_id: 1,
            user_id: 1,
            discount_paisa: 500
        });
    });

    test("Duplicate coupon usage for same order rejected", () => {
        expectReject(() => insertUsage({
            coupon_id: 1,
            order_id: 1,
            user_id: 1,
            discount_paisa: 500
        }));
    });

    test("Same coupon can be used on another order", () => {
        insertUsage({
            coupon_id: 1,
            order_id: 2,
            user_id: 1,
            discount_paisa: 500
        });
    });

    test("Different coupon cannot be used on the same order", () => {
        expectReject(() => insertUsage({
            coupon_id: 2,
            order_id: 1,
            user_id: 2,
            discount_paisa: 500
        }));
    });

    test("Zero discount usage rejected", () => {
        expectReject(() => insertUsage({
            coupon_id: 1,
            order_id: 3,
            discount_paisa: 0
        }));
    });

    test("Negative discount usage rejected", () => {
        expectReject(() => insertUsage({
            coupon_id: 1,
            order_id: 3,
            discount_paisa: -100
        }));
    });

    test("Nonexistent coupon rejected", () => {
        expectReject(() => insertUsage({
            coupon_id: 999,
            order_id: 3,
            discount_paisa: 500
        }));
    });

    test("Nonexistent order rejected", () => {
        expectReject(() => insertUsage({
            coupon_id: 1,
            order_id: 999,
            discount_paisa: 500
        }));
    });

    test("Nonexistent customer rejected", () => {
        expectReject(() => insertUsage({
            coupon_id: 1,
            order_id: 3,
            user_id: 999,
            discount_paisa: 500
        }));
    });

    // --------------------------------------------------------
    // 7. IMMUTABLE HISTORY TESTS
    // --------------------------------------------------------

    test("Coupon usage cannot be updated", () => {
        expectReject(() => {
            db.prepare(`
                UPDATE coupon_usage
                SET discount_paisa = 1000
                WHERE id = 1
            `).run();
        });
    });

    test("Coupon usage cannot be deleted", () => {
        expectReject(() => {
            db.prepare(`
                DELETE FROM coupon_usage
                WHERE id = 1
            `).run();
        });
    });

    // --------------------------------------------------------
    // 8. FOREIGN KEY TEST
    // --------------------------------------------------------

    test("Foreign key check passes", () => {
        const errors = db.pragma("foreign_key_check");

        if (errors.length > 0) {
            throw new Error(JSON.stringify(errors));
        }
    });

} catch (error) {
    console.error("\nMIGRATION TEST SETUP ERROR:");
    console.error(error);
    failed++;
} finally {
    console.log("\n==================================");
    console.log("MIGRATION 016 TEST SUMMARY");
    console.log("==================================");
    console.log(`Passed: ${passed}`);
    console.log(`Failed: ${failed}`);
    console.log(`Total: ${passed + failed}`);
    console.log("==================================");

    db.close();

    if (failed > 0) {
        console.log("\nMIGRATION 016 TESTS: FAILED");
        process.exitCode = 1;
    } else {
        console.log("\nMIGRATION 016 TESTS: SUCCESS");
    }
}
