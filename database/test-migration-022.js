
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

function tableExists(tableName) {
    return db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name = ?
    `).get(tableName);
}

function indexExists(indexName) {
    return db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'index'
        AND name = ?
    `).get(indexName);
}

try {
    console.log('\nMIGRATION 022 TESTS');
    console.log('====================\n');

    db.pragma('foreign_keys = ON');

    // --------------------------------------------------------
    // CREATE MINIMAL PARENT TABLES
    // These tables exist only in this in-memory test database.
    // --------------------------------------------------------

    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE products (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL,
            price_paisa INTEGER NOT NULL DEFAULT 0,
            status TEXT NOT NULL DEFAULT 'active'
        );

        CREATE TABLE product_variants (
            id INTEGER PRIMARY KEY,
            product_id INTEGER NOT NULL,
            UNIQUE (id, product_id),
            FOREIGN KEY (product_id)
                REFERENCES products(id)
                ON DELETE CASCADE
        );

        CREATE TABLE shopping_carts (
            id INTEGER PRIMARY KEY,
            user_id INTEGER
        );

        CREATE TABLE shopping_cart_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            cart_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            variant_id INTEGER,
            quantity INTEGER NOT NULL DEFAULT 1,
            added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

            FOREIGN KEY (cart_id)
                REFERENCES shopping_carts(id)
                ON DELETE CASCADE,

            FOREIGN KEY (product_id)
                REFERENCES products(id)
                ON DELETE RESTRICT,

            FOREIGN KEY (variant_id, product_id)
                REFERENCES product_variants(id, product_id)
                ON DELETE RESTRICT
        );

        CREATE UNIQUE INDEX idx_cart_items_unique_product
        ON shopping_cart_items(
            cart_id,
            product_id,
            COALESCE(variant_id, 0)
        );

        CREATE INDEX idx_cart_items_product
        ON shopping_cart_items(product_id);

        CREATE INDEX idx_cart_items_cart
        ON shopping_cart_items(cart_id);

        CREATE TABLE order_items (
            id INTEGER PRIMARY KEY,
            order_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL
        );

        CREATE TABLE return_items (
            id INTEGER PRIMARY KEY,
            return_request_id INTEGER NOT NULL,
            order_id INTEGER NOT NULL,
            order_item_id INTEGER NOT NULL
        );

        INSERT INTO users (id)
        VALUES (1), (2), (3);

        INSERT INTO products (id, name, price_paisa)
        VALUES
            (1, 'Engine Oil', 150000),
            (2, 'Oil Filter', 50000),
            (3, 'Air Filter', 70000),
            (4, 'Spark Plug', 30000),
            (10, 'Fixed Bundle', 250000),
            (11, 'Configurable Bundle', 0),
            (12, 'Second Bundle', 200000);

        INSERT INTO product_variants (id, product_id)
        VALUES
            (101, 1),
            (102, 2),
            (103, 3);

        INSERT INTO shopping_carts (id, user_id)
        VALUES (1, 1), (2, 2);
    `);

    // --------------------------------------------------------
    // LOAD AND EXECUTE MIGRATION 022
    // --------------------------------------------------------

    const migrationPath = path.join(
        __dirname,
        'migrations',
        '022_product_bundles_and_kits.sql'
    );

    if (!fs.existsSync(migrationPath)) {
        throw new Error(`Migration file not found: ${migrationPath}`);
    }

    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

    db.exec(migrationSQL);

    console.log('PASS: Migration 022 SQL executes successfully\n');

    // --------------------------------------------------------
    // TABLE EXISTENCE
    // --------------------------------------------------------

    const requiredTables = [
        'product_bundles',
        'product_bundle_components',
        'product_bundle_selection_groups',
        'product_bundle_selection_options',
        'shopping_cart_bundle_components',
        'product_bundle_reviews',
        'product_bundle_review_helpful_votes',
        'product_bundle_review_events',
        'order_bundle_components',
        'return_bundle_components'
    ];

    for (const tableName of requiredTables) {
        test(`Table ${tableName} exists`, () => {
            if (!tableExists(tableName)) {
                throw new Error(`Table ${tableName} was not found.`);
            }
        });
    }

    // --------------------------------------------------------
    // PRODUCT BUNDLE CREATION
    // --------------------------------------------------------

    test('Fixed bundle can be created', () => {
        db.prepare(`
            INSERT INTO product_bundles
                (product_id, bundle_type)
            VALUES (10, 'fixed')
        `).run();
    });

    test('Configurable bundle can be created', () => {
        db.prepare(`
            INSERT INTO product_bundles
                (product_id, bundle_type)
            VALUES (11, 'configurable')
        `).run();
    });

    test('Invalid bundle type rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundles
                    (product_id, bundle_type)
                VALUES (12, 'invalid')
            `).run();
        });
    });

    test('Duplicate bundle parent product rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundles
                    (product_id, bundle_type)
                VALUES (10, 'fixed')
            `).run();
        });
    });

    test('Percentage discount above 100 rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundles
                    (product_id, bundle_type, discount_type, discount_value)
                VALUES (12, 'fixed', 'percentage', 101)
            `).run();
        });
    });

    test('Zero fixed discount rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundles
                    (product_id, bundle_type, discount_type, discount_value)
                VALUES (12, 'fixed', 'fixed', 0)
            `).run();
        });
    });

    test('Discount type without discount value rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundles
                    (product_id, bundle_type, discount_type)
                VALUES (12, 'fixed', 'percentage')
            `).run();
        });
    });

    test('Invalid package weight rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundles
                    (product_id, bundle_type, package_weight_grams)
                VALUES (12, 'fixed', 0)
            `).run();
        });
    });

    test('Invalid availability date range rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundles
                    (product_id, bundle_type, starts_at, ends_at)
                VALUES (
                    12,
                    'fixed',
                    '2026-12-20',
                    '2026-12-10'
                )
            `).run();
        });
    });

    // --------------------------------------------------------
    // FIXED BUNDLE COMPONENTS
    // --------------------------------------------------------

    const fixedBundleId = db.prepare(`
        SELECT id
        FROM product_bundles
        WHERE product_id = 10
    `).get().id;

    test('Fixed bundle component accepted', () => {
        db.prepare(`
            INSERT INTO product_bundle_components
                (bundle_id, component_product_id, quantity)
            VALUES (?, 1, 2)
        `).run(fixedBundleId);
    });

    test('Fixed bundle component with matching variant accepted', () => {
        db.prepare(`
            INSERT INTO product_bundle_components
                (bundle_id, component_product_id, component_variant_id, quantity)
            VALUES (?, 2, 102, 1)
        `).run(fixedBundleId);
    });

    test('Variant belonging to another product rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_components
                    (bundle_id, component_product_id, component_variant_id, quantity)
                VALUES (?, 1, 102, 1)
            `).run(fixedBundleId);
        });
    });

    test('Zero component quantity rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_components
                    (bundle_id, component_product_id, quantity)
                VALUES (?, 3, 0)
            `).run(fixedBundleId);
        });
    });

    test('Duplicate component without variant rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_components
                    (bundle_id, component_product_id, quantity)
                VALUES (?, 1, 1)
            `).run(fixedBundleId);
        });
    });

    test('Duplicate component with same variant rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_components
                    (bundle_id, component_product_id, component_variant_id, quantity)
                VALUES (?, 2, 102, 2)
            `).run(fixedBundleId);
        });
    });

    test('Bundle cannot contain itself', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_components
                    (bundle_id, component_product_id, quantity)
                VALUES (?, 10, 1)
            `).run(fixedBundleId);
        });
    });

    test('Same component can be used in another bundle', () => {
        const secondBundleId = db.prepare(`
            SELECT id
            FROM product_bundles
            WHERE product_id = 11
        `).get().id;

        db.prepare(`
            INSERT INTO product_bundle_components
                (bundle_id, component_product_id, quantity)
            VALUES (?, 1, 1)
        `).run(secondBundleId);
    });

    // --------------------------------------------------------
    // CONFIGURABLE SELECTION GROUPS AND OPTIONS
    // --------------------------------------------------------

    const configurableBundleId = db.prepare(`
        SELECT id
        FROM product_bundles
        WHERE product_id = 11
    `).get().id;

    let groupId;
    let optionId;

    test('Selection group accepted', () => {
        const result = db.prepare(`
            INSERT INTO product_bundle_selection_groups
                (bundle_id, name, min_selections, max_selections)
            VALUES (?, 'Choose an oil filter', 1, 1)
        `).run(configurableBundleId);

        groupId = Number(result.lastInsertRowid);
    });

    test('Selection group with invalid limits rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_selection_groups
                    (bundle_id, name, min_selections, max_selections)
                VALUES (?, 'Invalid group', 3, 2)
            `).run(configurableBundleId);
        });
    });

    test('Selection group with empty name rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_selection_groups
                    (bundle_id, name)
                VALUES (?, '   ')
            `).run(configurableBundleId);
        });
    });

    test('Selection option accepted', () => {
        const result = db.prepare(`
            INSERT INTO product_bundle_selection_options
                (selection_group_id, component_product_id, quantity)
            VALUES (?, 2, 1)
        `).run(groupId);

        optionId = Number(result.lastInsertRowid);
    });

    test('Selection option with matching variant accepted', () => {
        db.prepare(`
            INSERT INTO product_bundle_selection_options
                (selection_group_id, component_product_id, component_variant_id)
            VALUES (?, 2, 102)
        `).run(groupId);
    });

    test('Selection option with incorrect variant rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_selection_options
                    (selection_group_id, component_product_id, component_variant_id)
                VALUES (?, 1, 102)
            `).run(groupId);
        });
    });

    test('Duplicate selection option without variant rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_selection_options
                    (selection_group_id, component_product_id)
                VALUES (?, 2)
            `).run(groupId);
        });
    });

    // --------------------------------------------------------
    // SHOPPING CART INTEGRATION
    // --------------------------------------------------------

    test('Ordinary product cart line accepted', () => {
        db.prepare(`
            INSERT INTO shopping_cart_items
                (cart_id, product_id, quantity)
            VALUES (1, 1, 1)
        `).run();
    });

    test('Ordinary product duplicate cart line rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_items
                    (cart_id, product_id, quantity)
                VALUES (1, 1, 2)
            `).run();
        });
    });

    test('Ordinary product with variant accepted', () => {
        db.prepare(`
            INSERT INTO shopping_cart_items
                (cart_id, product_id, variant_id, quantity)
            VALUES (1, 2, 102, 1)
        `).run();
    });

    test('Bundle cart line without configuration hash rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_items
                    (cart_id, product_id, quantity)
                VALUES (1, 10, 1)
            `).run();
        });
    });

    let fixedCartItemId;

    test('Fixed bundle cart line with configuration hash accepted', () => {
        const result = db.prepare(`
            INSERT INTO shopping_cart_items
                (cart_id, product_id, quantity, bundle_configuration_hash)
            VALUES (1, 10, 1, 'fixed_hash_001')
        `).run();

        fixedCartItemId = Number(result.lastInsertRowid);
    });

    test('Bundle configuration without bundle parent rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_items
                    (cart_id, product_id, bundle_configuration_hash)
                VALUES (1, 1, 'invalid_hash')
            `).run();
        });
    });

    test('Bundle cart line with variant rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_items
                    (cart_id, product_id, variant_id, bundle_configuration_hash)
                VALUES (1, 10, 101, 'invalid_hash_002')
            `).run();
        });
    });

    test('Same bundle configuration duplicate rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_items
                    (cart_id, product_id, bundle_configuration_hash)
                VALUES (1, 10, 'fixed_hash_001')
            `).run();
        });
    });

    test('Different bundle configuration can be added separately', () => {
        db.prepare(`
            INSERT INTO shopping_cart_items
                (cart_id, product_id, bundle_configuration_hash)
            VALUES (1, 10, 'fixed_hash_002')
        `).run();
    });

    test('Same bundle configuration can exist in another cart', () => {
        db.prepare(`
            INSERT INTO shopping_cart_items
                (cart_id, product_id, bundle_configuration_hash)
            VALUES (2, 10, 'fixed_hash_001')
        `).run();
    });

    test('Fixed component can be saved to bundle cart line', () => {
        const componentId = db.prepare(`
            SELECT id
            FROM product_bundle_components
            WHERE bundle_id = ?
            AND component_product_id = 1
            AND component_variant_id IS NULL
        `).get(fixedBundleId).id;

        db.prepare(`
            INSERT INTO shopping_cart_bundle_components (
                cart_item_id,
                fixed_component_id,
                component_product_id,
                quantity_per_bundle
            )
            VALUES (?, ?, 1, 2)
        `).run(fixedCartItemId, componentId);
    });

    let configurableCartItemId;

    test('Configurable bundle cart line accepted', () => {
        const result = db.prepare(`
            INSERT INTO shopping_cart_items
                (cart_id, product_id, bundle_configuration_hash)
            VALUES (1, 11, 'config_hash_001')
        `).run();

        configurableCartItemId = Number(result.lastInsertRowid);
    });

    test('Valid configurable selection saved to cart', () => {
        db.prepare(`
            INSERT INTO shopping_cart_bundle_components (
                cart_item_id,
                selection_group_id,
                selection_option_id,
                component_product_id,
                quantity_per_bundle
            )
            VALUES (?, ?, ?, 2, 1)
        `).run(configurableCartItemId, groupId, optionId);
    });

    test('Configurable option from another bundle rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_bundle_components (
                    cart_item_id,
                    selection_group_id,
                    selection_option_id,
                    component_product_id,
                    quantity_per_bundle
                )
                VALUES (?, ?, ?, 2, 1)
            `).run(fixedCartItemId, groupId, optionId);
        });
    });

    test('Cart component with no source rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_bundle_components (
                    cart_item_id,
                    component_product_id,
                    quantity_per_bundle
                )
                VALUES (?, 1, 1)
            `).run(fixedCartItemId);
        });
    });

    test('Cart component with both sources rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO shopping_cart_bundle_components (
                    cart_item_id,
                    selection_group_id,
                    selection_option_id,
                    fixed_component_id,
                    component_product_id,
                    quantity_per_bundle
                )
                VALUES (?, ?, ?, 1, 2, 1)
            `).run(configurableCartItemId, groupId, optionId);
        });
    });

    // --------------------------------------------------------
    // ORDER COMPONENT SNAPSHOTS
    // --------------------------------------------------------

    test('Order bundle component snapshot accepted', () => {
        db.prepare(`
            INSERT INTO order_items (id, order_id, product_id)
            VALUES (1, 100, 10)
        `).run();

        db.prepare(`
            INSERT INTO order_bundle_components (
                order_item_id,
                component_product_id,
                component_name,
                component_sku,
                quantity_per_bundle,
                total_component_quantity,
                original_unit_price_paisa,
                allocated_unit_price_paisa,
                allocated_total_price_paisa
            )
            VALUES (
                1, 1, 'Engine Oil', 'OIL-001',
                2, 2, 150000, 125000, 250000
            )
        `).run();
    });

    test('Order component cannot have zero quantity', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO order_bundle_components (
                    order_item_id,
                    component_name,
                    quantity_per_bundle,
                    total_component_quantity,
                    original_unit_price_paisa,
                    allocated_unit_price_paisa,
                    allocated_total_price_paisa
                )
                VALUES (1, 'Invalid component', 0, 1, 100, 100, 100)
            `).run();
        });
    });

    test('Order component snapshot does not require live product reference', () => {
        db.prepare(`
            INSERT INTO order_bundle_components (
                order_item_id,
                component_product_id,
                component_name,
                quantity_per_bundle,
                total_component_quantity,
                original_unit_price_paisa,
                allocated_unit_price_paisa,
                allocated_total_price_paisa
            )
            VALUES (
                1, 999, 'Historical archived component',
                1, 1, 100, 100, 100
            )
        `).run();
    });

    // --------------------------------------------------------
    // BUNDLE REVIEWS
    // --------------------------------------------------------

    test('Bundle review can be submitted as pending', () => {
        db.prepare(`
            INSERT INTO product_bundle_reviews (
                bundle_id,
                user_id,
                rating,
                review_text
            )
            VALUES (?, 1, 5, 'Good bundle')
        `).run(fixedBundleId);
    });

    test('Invalid review rating rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_reviews (
                    bundle_id,
                    user_id,
                    rating
                )
                VALUES (?, 2, 6)
            `).run(fixedBundleId);
        });
    });

    test('Duplicate customer review for same bundle rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_reviews (
                    bundle_id,
                    user_id,
                    rating
                )
                VALUES (?, 1, 4)
            `).run(fixedBundleId);
        });
    });

    test('Approved review without approval details rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_reviews (
                    bundle_id,
                    user_id,
                    rating,
                    status
                )
                VALUES (?, 2, 5, 'approved')
            `).run(fixedBundleId);
        });
    });

    test('Verified review without order item rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_reviews (
                    bundle_id,
                    user_id,
                    rating,
                    verification_status
                )
                VALUES (?, 2, 5, 'verified')
            `).run(fixedBundleId);
        });
    });

    test('Helpful vote on pending review rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_review_helpful_votes
                    (review_id, user_id)
                VALUES (1, 2)
            `).run();
        });
    });

    test('Review can be approved with approval details', () => {
        db.prepare(`
            UPDATE product_bundle_reviews
            SET
                status = 'approved',
                approved_at = CURRENT_TIMESTAMP,
                approved_by = 3
            WHERE id = 1
        `).run();
    });

    test('Helpful vote on approved review accepted', () => {
        db.prepare(`
            INSERT INTO product_bundle_review_helpful_votes
                (review_id, user_id)
            VALUES (1, 2)
        `).run();
    });

    test('Customer cannot vote on own bundle review', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_review_helpful_votes
                    (review_id, user_id)
                VALUES (1, 1)
            `).run();
        });
    });

    test('Duplicate helpful vote rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO product_bundle_review_helpful_votes
                    (review_id, user_id)
                VALUES (1, 2)
            `).run();
        });
    });

    // --------------------------------------------------------
    // BUNDLE REVIEW EVENTS
    // --------------------------------------------------------

    test('Bundle review event accepted', () => {
        db.prepare(`
            INSERT INTO product_bundle_review_events (
                review_id,
                actor_user_id,
                event_type,
                previous_status,
                new_status
            )
            VALUES (1, 3, 'review_approved', 'pending', 'approved')
        `).run();
    });

    test('Bundle review event cannot be updated', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE product_bundle_review_events
                SET note = 'Changed'
                WHERE id = 1
            `).run();
        });
    });

    test('Bundle review event cannot be deleted', () => {
        expectFailure(() => {
            db.prepare(`
                DELETE FROM product_bundle_review_events
                WHERE id = 1
            `).run();
        });
    });

    // --------------------------------------------------------
    // RETURN BUNDLE COMPONENTS
    // --------------------------------------------------------

    test('Return item for bundle order accepted', () => {
        db.prepare(`
            INSERT INTO return_items (
                id,
                return_request_id,
                order_id,
                order_item_id
            )
            VALUES (1, 500, 100, 1)
        `).run();
    });

    test('Return bundle component linked to correct order line', () => {
        db.prepare(`
            INSERT INTO return_bundle_components (
                return_item_id,
                order_item_id,
                order_bundle_component_id,
                quantity
            )
            VALUES (1, 1, 1, 1)
        `).run();
    });

    test('Return component quantity must be positive', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO return_bundle_components (
                    return_item_id,
                    order_item_id,
                    order_bundle_component_id,
                    quantity
                )
                VALUES (1, 1, 1, 0)
            `).run();
        });
    });

    test('Return component cannot reference a different order line', () => {
        db.prepare(`
            INSERT INTO order_items (id, order_id, product_id)
            VALUES (2, 101, 10)
        `).run();

        db.prepare(`
            INSERT INTO return_items (
                id,
                return_request_id,
                order_id,
                order_item_id
            )
            VALUES (2, 501, 101, 2)
        `).run();

        expectFailure(() => {
            db.prepare(`
                INSERT INTO return_bundle_components (
                    return_item_id,
                    order_item_id,
                    order_bundle_component_id,
                    quantity
                )
                VALUES (2, 2, 1, 1)
            `).run();
        });
    });

    // --------------------------------------------------------
    // INDEXES
    // --------------------------------------------------------

    test('Ordinary cart unique index exists', () => {
        if (!indexExists('idx_cart_items_unique_product')) {
            throw new Error('Ordinary cart unique index is missing.');
        }
    });

    test('Bundle cart unique index exists', () => {
        if (!indexExists('idx_cart_items_unique_bundle')) {
            throw new Error('Bundle cart unique index is missing.');
        }
    });

    test('Original cart lookup indexes remain', () => {
        if (
            !indexExists('idx_cart_items_product') ||
            !indexExists('idx_cart_items_cart')
        ) {
            throw new Error('An original cart lookup index is missing.');
        }
    });

    test('Return component composite indexes exist', () => {
        if (
            !indexExists('idx_return_items_id_order_item') ||
            !indexExists('idx_order_bundle_components_id_order_item')
        ) {
            throw new Error('Required return relationship indexes are missing.');
        }
    });

    // --------------------------------------------------------
    // FOREIGN KEY AND DATABASE INTEGRITY
    // --------------------------------------------------------

    test('Foreign key check passes', () => {
        const errors = db.pragma('foreign_key_check');

        if (errors.length > 0) {
            throw new Error(JSON.stringify(errors));
        }
    });

    test('SQLite integrity check passes', () => {
        const result = db.pragma('integrity_check');

        if (
            result.length !== 1 ||
            result[0].integrity_check !== 'ok'
        ) {
            throw new Error(JSON.stringify(result));
        }
    });

} catch (error) {
    failed++;
    console.log(`\nMIGRATION SETUP ERROR: ${error.message}`);
} finally {
    console.log('\n====================');
    console.log('MIGRATION 022 SUMMARY');
    console.log('====================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    db.close();

    if (failed > 0) {
        process.exitCode = 1;
    }
}
