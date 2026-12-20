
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

function expectError(callback) {
    let thrown = false;

    try {
        callback();
    } catch {
        thrown = true;
    }

    if (!thrown) {
        throw new Error("Expected an error, but none occurred.");
    }
}

try {
    db.pragma("foreign_keys = ON");

    // Minimal parent tables for isolated migration testing.
    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE vehicle_variants (
            id INTEGER PRIMARY KEY
        );
    `);

    const migrationPath = path.join(
        __dirname,
        "migrations",
        "014_customer_saved_vehicles.sql"
    );

    const migrationSQL = fs.readFileSync(migrationPath, "utf8");

    test("Migration SQL executes successfully", () => {
        db.exec(migrationSQL);
    });

    test("Saved vehicles table exists", () => {
        const result = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            AND name = 'user_saved_vehicles'
        `).get();

        if (!result) throw new Error("Table not found");
    });

    // Test parent records.
    db.exec(`
        INSERT INTO users (id) VALUES (1), (2);
        INSERT INTO vehicle_variants (id) VALUES (10), (20);
    `);

    test("Valid saved vehicle insertion", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id, vehicle_year, nickname)
            VALUES (1, 10, 2020, 'My Corolla')
        `).run();
    });

    test("Same customer can save another vehicle with same variant", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id, vehicle_year, nickname, registration_number)
            VALUES (1, 10, 2020, 'Family Corolla', 'ABC-123')
        `).run();
    });

    test("Multiple vehicles can be saved by one customer", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id, vehicle_year, nickname)
            VALUES (1, 20, 2022, 'My Honda')
        `).run();
    });

    test("Another customer can save the same variant", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id, vehicle_year)
            VALUES (2, 10, 2020)
        `).run();
    });

    test("Vehicle year can be NULL", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id)
            VALUES (2, 20)
        `).run();
    });

    test("Registration number can be NULL", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id, registration_number)
            VALUES (2, 20, NULL)
        `).run();
    });

    test("Only one default vehicle per customer", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id, is_default)
            VALUES (1, 10, 1)
        `).run();

        expectError(() => {
            db.prepare(`
                INSERT INTO user_saved_vehicles
                (user_id, variant_id, is_default)
                VALUES (1, 20, 1)
            `).run();
        });
    });

    test("Different customers can each have a default vehicle", () => {
        db.prepare(`
            INSERT INTO user_saved_vehicles
            (user_id, variant_id, is_default)
            VALUES (2, 10, 1)
        `).run();
    });

    test("Invalid vehicle year rejected", () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO user_saved_vehicles
                (user_id, variant_id, vehicle_year)
                VALUES (1, 10, 1800)
            `).run();
        });
    });

    test("Invalid default value rejected", () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO user_saved_vehicles
                (user_id, variant_id, is_default)
                VALUES (1, 10, 5)
            `).run();
        });
    });

    test("Empty nickname rejected", () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO user_saved_vehicles
                (user_id, variant_id, nickname)
                VALUES (1, 10, '   ')
            `).run();
        });
    });

    test("Empty registration number rejected", () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO user_saved_vehicles
                (user_id, variant_id, registration_number)
                VALUES (1, 10, '   ')
            `).run();
        });
    });

    test("Nonexistent customer rejected", () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO user_saved_vehicles
                (user_id, variant_id)
                VALUES (999, 10)
            `).run();
        });
    });

    test("Nonexistent vehicle variant rejected", () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO user_saved_vehicles
                (user_id, variant_id)
                VALUES (1, 999)
            `).run();
        });
    });

    test("Referenced customer cannot be deleted", () => {
        expectError(() => {
            db.prepare("DELETE FROM users WHERE id = 1").run();
        });
    });

    test("Referenced vehicle variant cannot be deleted", () => {
        expectError(() => {
            db.prepare("DELETE FROM vehicle_variants WHERE id = 10").run();
        });
    });

    test("Expected indexes exist", () => {
        const indexes = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'index'
            AND tbl_name = 'user_saved_vehicles'
        `).all().map(row => row.name);

        const expected = [
            "idx_user_saved_vehicles_user_id",
            "idx_user_saved_vehicles_variant_id",
            "uq_user_saved_vehicles_one_default",
            "idx_user_saved_vehicles_user_variant"
        ];

        for (const name of expected) {
            if (!indexes.includes(name)) {
                throw new Error(`Missing index: ${name}`);
            }
        }
    });

    test("Foreign key integrity check passes", () => {
        const errors = db.pragma("foreign_key_check");

        if (errors.length > 0) {
            throw new Error(JSON.stringify(errors));
        }
    });

    console.log("\n==================================");
    console.log("MIGRATION 014 TEST RESULTS");
    console.log("==================================");
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    if (failed > 0) {
        process.exitCode = 1;
    } else {
        console.log("\nMIGRATION 014 TESTS: SUCCESS");
    }

} catch (error) {
    console.error("\nTEST SCRIPT ERROR:", error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
