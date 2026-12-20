
const Database = require('better-sqlite3');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');

const db = new Database(databasePath, {
    readonly: true
});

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

try {
    console.log('\nMIGRATION 022 VERIFICATION');
    console.log('============================\n');

    // Migration history.
    test('Migration 022 recorded in schema_migrations', () => {
        const result = db.prepare(`
            SELECT version, applied_at
            FROM schema_migrations
            WHERE version = ?
        `).get('022_product_bundles_and_kits');

        if (!result) {
            throw new Error('Migration 022 record not found.');
        }

        console.log('\nMIGRATION RECORD:');
        console.table([result]);
    });

    // Required tables.
    const requiredTables = [
        'product_bundles',
        'product_bundle_components',
        'product_bundle_selection_groups',
        'product_bundle_selection_options',
        'shopping_cart_bundle_components',
        'order_bundle_components',
        'product_bundle_reviews',
        'product_bundle_review_helpful_votes',
        'product_bundle_review_events',
        'return_bundle_components'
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
                throw new Error(`Table ${tableName} not found.`);
            }
        });
    }

    // Column verification.
    const expectedColumns = {
        product_bundles: [
            'id',
            'product_id',
            'bundle_type',
            'discount_type',
            'discount_value',
            'coupon_eligible',
            'package_weight_grams',
            'package_length_mm',
            'package_width_mm',
            'package_height_mm',
            'use_component_weight',
            'starts_at',
            'ends_at',
            'created_by',
            'updated_by',
            'created_at',
            'updated_at'
        ],

        product_bundle_components: [
            'id',
            'bundle_id',
            'component_product_id',
            'component_variant_id',
            'quantity',
            'sort_order',
            'created_at'
        ],

        product_bundle_selection_groups: [
            'id',
            'bundle_id',
            'name',
            'description',
            'min_selections',
            'max_selections',
            'sort_order',
            'created_at',
            'updated_at'
        ],

        product_bundle_selection_options: [
            'id',
            'selection_group_id',
            'component_product_id',
            'component_variant_id',
            'quantity',
            'sort_order',
            'created_at'
        ],

        shopping_cart_bundle_components: [
            'id',
            'cart_item_id',
            'selection_group_id',
            'selection_option_id',
            'fixed_component_id',
            'component_product_id',
            'component_variant_id',
            'quantity_per_bundle',
            'created_at'
        ],

        order_bundle_components: [
            'id',
            'order_item_id',
            'component_product_id',
            'component_variant_id',
            'component_name',
            'component_sku',
            'component_variant_name',
            'quantity_per_bundle',
            'total_component_quantity',
            'original_unit_price_paisa',
            'allocated_unit_price_paisa',
            'allocated_total_price_paisa',
            'selection_group_name',
            'created_at'
        ],

        product_bundle_reviews: [
            'id',
            'bundle_id',
            'user_id',
            'order_item_id',
            'rating',
            'title',
            'review_text',
            'verification_status',
            'status',
            'created_at',
            'updated_at',
            'approved_at',
            'approved_by',
            'deleted_at'
        ],

        product_bundle_review_helpful_votes: [
            'id',
            'review_id',
            'user_id',
            'created_at'
        ],

        product_bundle_review_events: [
            'id',
            'review_id',
            'actor_user_id',
            'event_type',
            'previous_status',
            'new_status',
            'note',
            'created_at'
        ],

        return_bundle_components: [
            'id',
            'return_item_id',
            'order_item_id',
            'order_bundle_component_id',
            'quantity',
            'created_at'
        ]
    };

    for (const [tableName, columns] of Object.entries(expectedColumns)) {
        test(`Columns verified for ${tableName}`, () => {
            const actualColumns = db.pragma(
                `table_info(${tableName})`
            ).map(column => column.name);

            for (const column of columns) {
                if (!actualColumns.includes(column)) {
                    throw new Error(`Missing column: ${column}`);
                }
            }
        });
    }

    // Shopping cart column verification.
    test('Bundle configuration hash exists in shopping_cart_items', () => {
        const columns = db.pragma(
            'table_info(shopping_cart_items)'
        );

        if (!columns.some(
            column => column.name === 'bundle_configuration_hash'
        )) {
            throw new Error(
                'bundle_configuration_hash column not found.'
            );
        }
    });

    // Index verification.
    const expectedIndexes = [
        'idx_product_bundles_type',
        'idx_product_bundles_dates',
        'idx_bundle_components_unique',
        'idx_bundle_components_bundle',
        'idx_bundle_components_product',
        'idx_bundle_selection_groups_bundle',
        'idx_bundle_selection_options_unique',
        'idx_bundle_selection_options_group',
        'idx_bundle_selection_options_product',
        'idx_cart_bundle_components_item',
        'idx_cart_bundle_components_product',
        'idx_cart_items_unique_product',
        'idx_cart_items_unique_bundle',
        'idx_order_bundle_components_id_order_item',
        'idx_order_bundle_components_order_item',
        'idx_bundle_reviews_bundle',
        'idx_bundle_reviews_user',
        'idx_bundle_reviews_approved',
        'idx_bundle_review_votes_user',
        'idx_bundle_review_events_review',
        'idx_return_items_id_order_item',
        'idx_return_bundle_components_return_item',
        'idx_return_bundle_components_order_component'
    ];

    for (const indexName of expectedIndexes) {
        test(`Index ${indexName} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'index'
                AND name = ?
            `).get(indexName);

            if (!result) {
                throw new Error(`Index ${indexName} not found.`);
            }
        });
    }

    // Trigger verification.
    const expectedTriggers = [
        'prevent_bundle_self_component_insert',
        'prevent_bundle_self_component_update',
        'validate_cart_bundle_component_insert',
        'validate_cart_bundle_line_insert',
        'validate_cart_bundle_line_update',
        'prevent_bundle_review_self_vote',
        'prevent_bundle_vote_on_unpublished_review',
        'prevent_bundle_review_event_update',
        'prevent_bundle_review_event_delete'
    ];

    for (const triggerName of expectedTriggers) {
        test(`Trigger ${triggerName} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'trigger'
                AND name = ?
            `).get(triggerName);

            if (!result) {
                throw new Error(`Trigger ${triggerName} not found.`);
            }
        });
    }

    // Foreign key verification.
    const expectedForeignKeys = {
        product_bundles: [
            'products',
            'users'
        ],

        product_bundle_components: [
            'product_bundles',
            'products',
            'product_variants'
        ],

        product_bundle_selection_groups: [
            'product_bundles'
        ],

        product_bundle_selection_options: [
            'product_bundle_selection_groups',
            'products',
            'product_variants'
        ],

        shopping_cart_bundle_components: [
            'shopping_cart_items',
            'product_bundle_selection_groups',
            'product_bundle_selection_options',
            'product_bundle_components',
            'products',
            'product_variants'
        ],

        order_bundle_components: [
            'order_items'
        ],

        product_bundle_reviews: [
            'product_bundles',
            'users',
            'order_items'
        ],

        product_bundle_review_helpful_votes: [
            'product_bundle_reviews',
            'users'
        ],

        product_bundle_review_events: [
            'product_bundle_reviews',
            'users'
        ],

        return_bundle_components: [
            'return_items',
            'order_bundle_components'
        ]
    };

    for (const [tableName, expectedTables] of Object.entries(expectedForeignKeys)) {
        test(`Foreign keys verified for ${tableName}`, () => {
            const foreignKeys = db.pragma(
                `foreign_key_list(${tableName})`
            );

            const referencedTables = [
                ...new Set(
                    foreignKeys.map(foreignKey => foreignKey.table)
                )
            ];

            for (const table of expectedTables) {
                if (!referencedTables.includes(table)) {
                    throw new Error(
                        `Missing foreign key to ${table}.`
                    );
                }
            }
        });
    }

    // Unique index verification.
    test('Fixed bundle component uniqueness index is unique', () => {
        const result = db.pragma(
            'index_list(product_bundle_components)'
        ).find(index =>
            index.name === 'idx_bundle_components_unique'
        );

        if (!result || result.unique !== 1) {
            throw new Error(
                'Fixed bundle component unique index is incorrect.'
            );
        }
    });

    test('Selection option uniqueness index is unique', () => {
        const result = db.pragma(
            'index_list(product_bundle_selection_options)'
        ).find(index =>
            index.name === 'idx_bundle_selection_options_unique'
        );

        if (!result || result.unique !== 1) {
            throw new Error(
                'Selection option unique index is incorrect.'
            );
        }
    });

    test('Ordinary cart unique index is partial and unique', () => {
        const result = db.pragma(
            'index_list(shopping_cart_items)'
        ).find(index =>
            index.name === 'idx_cart_items_unique_product'
        );

        if (!result || result.unique !== 1 || result.partial !== 1) {
            throw new Error(
                'Ordinary cart unique index is incorrect.'
            );
        }
    });

    test('Bundle cart unique index is partial and unique', () => {
        const result = db.pragma(
            'index_list(shopping_cart_items)'
        ).find(index =>
            index.name === 'idx_cart_items_unique_bundle'
        );

        if (!result || result.unique !== 1 || result.partial !== 1) {
            throw new Error(
                'Bundle cart unique index is incorrect.'
            );
        }
    });

    test('Return component composite index exists', () => {
        const result = db.pragma(
            'index_list(order_bundle_components)'
        ).find(index =>
            index.name === 'idx_order_bundle_components_id_order_item'
        );

        if (!result || result.unique !== 1) {
            throw new Error(
                'Order bundle component composite index is incorrect.'
            );
        }
    });

    // Table count.
    const tables = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all();

    console.log('\nTOTAL DATABASE TABLES:', tables.length);

    test('Database has 85 tables', () => {
        if (tables.length !== 85) {
            throw new Error(
                `Expected 85 tables, found ${tables.length}.`
            );
        }
    });

    // Foreign key and integrity checks.
    test('Database foreign key check passes', () => {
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
    console.log(`\nVERIFICATION ERROR: ${error.message}`);

} finally {
    console.log('\n============================');
    console.log('MIGRATION 022 SUMMARY');
    console.log('============================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    db.close();

    if (failed > 0) {
        process.exitCode = 1;
    }
}
