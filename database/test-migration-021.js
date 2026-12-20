
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const db = new Database(':memory:');

let passed = 0;
let failed = 0;

function test(description, callback) {
    try {
        callback();
        passed++;
        console.log(`PASS: ${description}`);
    } catch (error) {
        failed++;
        console.log(`FAIL: ${description}`);
        console.log(`      ${error.message}`);
    }
}

function expectFailure(callback) {
    let failedAsExpected = false;

    try {
        callback();
    } catch (error) {
        failedAsExpected = true;
    }

    if (!failedAsExpected) {
        throw new Error('Expected operation to fail, but it succeeded.');
    }
}

try {
    console.log('\nMIGRATION 021 TESTS');
    console.log('====================\n');

    db.pragma('foreign_keys = ON');

    // --------------------------------------------------------
    // Create minimal parent tables for isolated testing.
    // These are test-only tables in the in-memory database.
    // --------------------------------------------------------

    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE products (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE product_variants (
            id INTEGER PRIMARY KEY,
            product_id INTEGER NOT NULL,
            UNIQUE (id, product_id),
            FOREIGN KEY (product_id)
                REFERENCES products(id)
                ON DELETE CASCADE
        );

        INSERT INTO users (id) VALUES (1), (2);

        INSERT INTO products (id)
        VALUES (1), (2), (3), (4), (5), (6);

        INSERT INTO product_variants (id, product_id)
        VALUES
            (101, 1),
            (102, 2),
            (103, 3);
    `);

    // --------------------------------------------------------
    // Load and execute the actual migration SQL.
    // --------------------------------------------------------

    const migrationPath = path.join(
        __dirname,
        'migrations',
        '021_product_comparison_and_recently_viewed.sql'
    );

    if (!fs.existsSync(migrationPath)) {
        throw new Error(`Migration file not found: ${migrationPath}`);
    }

    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

    db.exec(migrationSQL);

    console.log('PASS: Migration 021 SQL executes successfully\n');

    // --------------------------------------------------------
    // TABLE EXISTENCE
    // --------------------------------------------------------

    const requiredTables = [
        'product_comparison_lists',
        'product_comparison_items',
        'recently_viewed_products'
    ];

    for (const tableName of requiredTables) {
        test(`Table ${tableName} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                AND name = ?
            `).get(tableName);

            if (!result) {
                throw new Error(`Table ${tableName} was not found.`);
            }
        });
    }

    // --------------------------------------------------------
    // COMPARISON LIST OWNERSHIP
    // --------------------------------------------------------

    test('Customer comparison list accepted', () => {
        db.prepare(`
            INSERT INTO product_comparison_lists (user_id)
            VALUES (1)
        `).run();
    });

    test('Guest comparison list accepted', () => {
        db.prepare(`
            INSERT INTO product_comparison_lists (session_token_hash)
            VALUES ('guest_hash_001')
        `).run();
    });

    test('Comparison list cannot have both customer and guest ownership', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_comparison_lists
                    (user_id, session_token_hash)
                VALUES (2, 'guest_hash_002')
            `).run();
        });
    });

    test('Comparison list cannot have no owner', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_comparison_lists DEFAULT VALUES
            `).run();
        });
    });

    test('Empty guest session hash rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_comparison_lists (session_token_hash)
                VALUES ('   ')
            `).run();
        });
    });

    test('Only one active comparison list per customer', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_comparison_lists (user_id)
                VALUES (1)
            `).run();
        });
    });

    test('Only one active comparison list per guest', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_comparison_lists (session_token_hash)
                VALUES ('guest_hash_001')
            `).run();
        });
    });

    test('Deleted comparison list allows a new active list', () => {
        db.prepare(`
            UPDATE product_comparison_lists
            SET deleted_at = CURRENT_TIMESTAMP
            WHERE user_id = 1
        `).run();

        db.prepare(`
            INSERT INTO product_comparison_lists (user_id)
            VALUES (1)
        `).run();
    });

    // --------------------------------------------------------
    // COMPARISON ITEMS
    // --------------------------------------------------------

    const customerListId = db.prepare(`
        SELECT id
        FROM product_comparison_lists
        WHERE user_id = 1
        AND deleted_at IS NULL
    `).get().id;

    test('Product can be added to comparison list', () => {
        db.prepare(`
            INSERT INTO product_comparison_items
                (comparison_list_id, product_id)
            VALUES (?, 1)
        `).run(customerListId);
    });

    test('Product with matching variant can be added', () => {
        db.prepare(`
            INSERT INTO product_comparison_items
                (comparison_list_id, product_id, variant_id)
            VALUES (?, 2, 102)
        `).run(customerListId);
    });

    test('Variant belonging to another product is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_comparison_items
                    (comparison_list_id, product_id, variant_id)
                VALUES (?, 1, 102)
            `).run(customerListId);
        });
    });

    test('Duplicate product in same comparison list rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_comparison_items
                    (comparison_list_id, product_id)
                VALUES (?, 1)
            `).run(customerListId);
        });
    });

    test('Same product can be added to a different comparison list', () => {
        db.prepare(`
            INSERT INTO product_comparison_lists (user_id)
            VALUES (2)
        `).run();

        const secondListId = db.prepare(`
            SELECT id
            FROM product_comparison_lists
            WHERE user_id = 2
        `).get().id;

        db.prepare(`
            INSERT INTO product_comparison_items
                (comparison_list_id, product_id)
            VALUES (?, 1)
        `).run(secondListId);
    });

    test('Comparison item is deleted when its list is deleted', () => {
        const before = db.prepare(`
            SELECT COUNT(*) AS total
            FROM product_comparison_items
            WHERE comparison_list_id = ?
        `).get(customerListId).total;

        db.prepare(`
            DELETE FROM product_comparison_lists
            WHERE id = ?
        `).run(customerListId);

        const after = db.prepare(`
            SELECT COUNT(*) AS total
            FROM product_comparison_items
            WHERE comparison_list_id = ?
        `).get(customerListId).total;

        if (before === 0 || after !== 0) {
            throw new Error('Comparison items were not deleted with their list.');
        }
    });

    // --------------------------------------------------------
    // RECENTLY VIEWED PRODUCTS
    // --------------------------------------------------------

    test('Customer recently viewed record accepted', () => {
        db.prepare(`
            INSERT INTO recently_viewed_products
                (user_id, product_id)
            VALUES (1, 1)
        `).run();
    });

    test('Guest recently viewed record accepted', () => {
        db.prepare(`
            INSERT INTO recently_viewed_products
                (session_token_hash, product_id)
            VALUES ('guest_hash_001', 2)
        `).run();
    });

    test('Recently viewed record cannot have both owners', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO recently_viewed_products
                    (user_id, session_token_hash, product_id)
                VALUES (2, 'guest_hash_002', 3)
            `).run();
        });
    });

    test('Recently viewed record cannot have no owner', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO recently_viewed_products (product_id)
                VALUES (3)
            `).run();
        });
    });

    test('Duplicate customer product history rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO recently_viewed_products
                    (user_id, product_id)
                VALUES (1, 1)
            `).run();
        });
    });

    test('Duplicate guest product history rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO recently_viewed_products
                    (session_token_hash, product_id)
                VALUES ('guest_hash_001', 2)
            `).run();
        });
    });

    test('Same product can be viewed by different customers', () => {
        db.prepare(`
            INSERT INTO recently_viewed_products
                (user_id, product_id)
            VALUES (2, 1)
        `).run();
    });

    test('Same product can be viewed by a customer and a guest', () => {
        db.prepare(`
            INSERT INTO recently_viewed_products
                (session_token_hash, product_id)
            VALUES ('guest_hash_003', 1)
        `).run();
    });

    test('Empty guest session hash rejected in history', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO recently_viewed_products
                    (session_token_hash, product_id)
                VALUES ('   ', 4)
            `).run();
        });
    });

    test('View count must be positive', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO recently_viewed_products
                    (user_id, product_id, view_count)
                VALUES (1, 5, 0)
            `).run();
        });
    });

    test('View count can be incremented on revisit', () => {
        const existing = db.prepare(`
            SELECT id, view_count
            FROM recently_viewed_products
            WHERE user_id = 1
            AND product_id = 1
        `).get();

        db.prepare(`
            UPDATE recently_viewed_products
            SET
                view_count = view_count + 1,
                last_viewed_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(existing.id);

        const updated = db.prepare(`
            SELECT view_count
            FROM recently_viewed_products
            WHERE id = ?
        `).get(existing.id);

        if (updated.view_count !== existing.view_count + 1) {
            throw new Error('View count did not increase.');
        }
    });

    test('Recently viewed record references an existing product', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO recently_viewed_products
                    (user_id, product_id)
                VALUES (1, 999)
            `).run();
        });
    });

    // --------------------------------------------------------
    // INDEXES AND DATABASE INTEGRITY
    // --------------------------------------------------------

    test('Comparison list indexes exist', () => {
        const indexes = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'index'
            AND tbl_name = 'product_comparison_lists'
        `).all().map(row => row.name);

        if (
            !indexes.includes('idx_comparison_lists_active_user') ||
            !indexes.includes('idx_comparison_lists_active_guest')
        ) {
            throw new Error('Required comparison list indexes are missing.');
        }
    });

    test('Recently viewed indexes exist', () => {
        const indexes = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'index'
            AND tbl_name = 'recently_viewed_products'
        `).all().map(row => row.name);

        const required = [
            'idx_recently_viewed_user_product',
            'idx_recently_viewed_guest_product',
            'idx_recently_viewed_user_date',
            'idx_recently_viewed_guest_date',
            'idx_recently_viewed_product'
        ];

        for (const name of required) {
            if (!indexes.includes(name)) {
                throw new Error(`Missing index: ${name}`);
            }
        }
    });

    test('Foreign key check passes', () => {
        const errors = db.pragma('foreign_key_check');

        if (errors.length > 0) {
            throw new Error(JSON.stringify(errors));
        }
    });

    test('SQLite integrity check passes', () => {
        const result = db.pragma('integrity_check');

        if (result.length !== 1 || result[0].integrity_check !== 'ok') {
            throw new Error(JSON.stringify(result));
        }
    });

} catch (error) {
    failed++;
    console.log(`\nMIGRATION SETUP ERROR: ${error.message}`);
} finally {
    console.log('\n====================');
    console.log('MIGRATION 021 SUMMARY');
    console.log('====================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    db.close();

    if (failed > 0) {
        process.exitCode = 1;
    }
}
