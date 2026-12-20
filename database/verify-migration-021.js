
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
    console.log('\nMIGRATION 021 VERIFICATION');
    console.log('============================\n');

    // Migration history.
    test('Migration 021 recorded in schema_migrations', () => {
        const result = db.prepare(`
            SELECT version, applied_at
            FROM schema_migrations
            WHERE version = ?
        `).get('021_product_comparison_and_recently_viewed');

        if (!result) {
            throw new Error('Migration 021 record not found.');
        }

        console.log('\nMIGRATION RECORD:');
        console.table([result]);
    });

    // Required tables.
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
                throw new Error(`Table ${tableName} not found.`);
            }
        });
    }

    // Column verification.
    const expectedColumns = {
        product_comparison_lists: [
            'id',
            'user_id',
            'session_token_hash',
            'created_at',
            'updated_at',
            'deleted_at'
        ],

        product_comparison_items: [
            'id',
            'comparison_list_id',
            'product_id',
            'variant_id',
            'added_at'
        ],

        recently_viewed_products: [
            'id',
            'user_id',
            'session_token_hash',
            'product_id',
            'first_viewed_at',
            'last_viewed_at',
            'view_count'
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

    // Index verification.
    const expectedIndexes = [
        'idx_comparison_lists_active_user',
        'idx_comparison_lists_active_guest',
        'idx_comparison_items_product',
        'idx_comparison_items_list',
        'idx_recently_viewed_user_product',
        'idx_recently_viewed_guest_product',
        'idx_recently_viewed_user_date',
        'idx_recently_viewed_guest_date',
        'idx_recently_viewed_product'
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

    // Foreign key verification.
    test('Comparison lists foreign keys verified', () => {
        const foreignKeys = db.pragma(
            'foreign_key_list(product_comparison_lists)'
        );

        if (
            foreignKeys.length !== 1 ||
            foreignKeys[0].table !== 'users'
        ) {
            throw new Error('Unexpected comparison list foreign keys.');
        }
    });

    test('Comparison items foreign keys verified', () => {
        const foreignKeys = db.pragma(
            'foreign_key_list(product_comparison_items)'
        );

        const referencedTables = foreignKeys.map(
            foreignKey => foreignKey.table
        );

        for (const table of [
            'product_comparison_lists',
            'products',
            'product_variants'
        ]) {
            if (!referencedTables.includes(table)) {
                throw new Error(`Missing foreign key to ${table}.`);
            }
        }
    });

    test('Recently viewed foreign keys verified', () => {
        const foreignKeys = db.pragma(
            'foreign_key_list(recently_viewed_products)'
        );

        const referencedTables = foreignKeys.map(
            foreignKey => foreignKey.table
        );

        for (const table of ['users', 'products']) {
            if (!referencedTables.includes(table)) {
                throw new Error(`Missing foreign key to ${table}.`);
            }
        }
    });

    // Unique constraints.
    test('Comparison list unique customer index is partial and unique', () => {
        const result = db.pragma(
            'index_list(product_comparison_lists)'
        ).find(index =>
            index.name === 'idx_comparison_lists_active_user'
        );

        if (!result || result.unique !== 1 || result.partial !== 1) {
            throw new Error('Customer comparison list index is incorrect.');
        }
    });

    test('Comparison list unique guest index is partial and unique', () => {
        const result = db.pragma(
            'index_list(product_comparison_lists)'
        ).find(index =>
            index.name === 'idx_comparison_lists_active_guest'
        );

        if (!result || result.unique !== 1 || result.partial !== 1) {
            throw new Error('Guest comparison list index is incorrect.');
        }
    });

    test('Recently viewed customer uniqueness index is partial and unique', () => {
        const result = db.pragma(
            'index_list(recently_viewed_products)'
        ).find(index =>
            index.name === 'idx_recently_viewed_user_product'
        );

        if (!result || result.unique !== 1 || result.partial !== 1) {
            throw new Error('Customer history index is incorrect.');
        }
    });

    test('Recently viewed guest uniqueness index is partial and unique', () => {
        const result = db.pragma(
            'index_list(recently_viewed_products)'
        ).find(index =>
            index.name === 'idx_recently_viewed_guest_product'
        );

        if (!result || result.unique !== 1 || result.partial !== 1) {
            throw new Error('Guest history index is incorrect.');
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

    test('Database has 75 tables', () => {
        if (tables.length !== 75) {
            throw new Error(`Expected 75 tables, found ${tables.length}.`);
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
    console.log('MIGRATION 021 SUMMARY');
    console.log('============================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    db.close();

    if (failed > 0) {
        process.exitCode = 1;
    }
}
