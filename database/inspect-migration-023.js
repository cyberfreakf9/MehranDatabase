
const Database = require('better-sqlite3');
const path = require('path');

const databasePath = path.join(
    __dirname,
    'mehranautos.db'
);

const migrationVersion =
    '023_product_stock_and_price_alerts';

const expectedTables = [
    'product_alerts',
    'product_alert_events'
];

const expectedIndexes = [
    'idx_product_alerts_user_created',
    'idx_product_alerts_product',
    'idx_product_alerts_variant',
    'idx_product_alerts_active_stock',
    'idx_product_alerts_active_price',
    'idx_product_alerts_unique_active',
    'idx_product_alert_events_alert'
];

const expectedTriggers = [
    'prevent_product_alert_event_update',
    'prevent_product_alert_event_delete'
];

let db;

try {
    console.log('\n============================================');
    console.log('MIGRATION 023 - DATABASE INSPECTION');
    console.log('============================================\n');

    db = new Database(databasePath, {
        readonly: true
    });

    // --------------------------------------------------------
    // 1. DATABASE INFORMATION
    // --------------------------------------------------------

    console.log('DATABASE FILE:');
    console.log(databasePath);

    console.log('\nSQLITE VERSION:');
    console.log(db.prepare(
        'SELECT sqlite_version() AS version'
    ).get());

    // --------------------------------------------------------
    // 2. MIGRATION HISTORY
    // --------------------------------------------------------

    console.log('\n========== MIGRATION HISTORY ==========\n');

    const migrationRecord = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        WHERE version = ?
    `).get(migrationVersion);

    console.log(
        migrationRecord
            ? migrationRecord
            : 'Migration 023 is NOT yet recorded.'
    );

    const latestMigrations = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        ORDER BY applied_at DESC
        LIMIT 5
    `).all();

    console.log('\nLATEST FIVE MIGRATIONS:');
    console.table(latestMigrations);

    // --------------------------------------------------------
    // 3. REQUIRED PARENT TABLES
    // --------------------------------------------------------

    console.log('\n========== PARENT TABLES ==========\n');

    const parentTables = [
        'users',
        'products',
        'product_variants',
        'inventory',
        'notifications',
        'notification_deliveries',
        'notification_events'
    ];

    for (const table of parentTables) {
        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(table);

        console.log(
            exists ? 'PASS:' : 'MISSING:',
            table
        );
    }

    // --------------------------------------------------------
    // 4. CHECK WHETHER NEW TABLES ALREADY EXIST
    // --------------------------------------------------------

    console.log('\n========== MIGRATION TABLE CHECK ==========\n');

    for (const table of expectedTables) {
        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(table);

        console.log(
            exists ? 'ALREADY EXISTS:' : 'NOT CREATED:',
            table
        );
    }

    // --------------------------------------------------------
    // 5. CHECK WHETHER NEW INDEXES ALREADY EXIST
    // --------------------------------------------------------

    console.log('\n========== INDEX CHECK ==========\n');

    for (const index of expectedIndexes) {
        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'index'
              AND name = ?
        `).get(index);

        console.log(
            exists ? 'ALREADY EXISTS:' : 'NOT CREATED:',
            index
        );
    }

    // --------------------------------------------------------
    // 6. CHECK WHETHER NEW TRIGGERS ALREADY EXIST
    // --------------------------------------------------------

    console.log('\n========== TRIGGER CHECK ==========\n');

    for (const trigger of expectedTriggers) {
        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'trigger'
              AND name = ?
        `).get(trigger);

        console.log(
            exists ? 'ALREADY EXISTS:' : 'NOT CREATED:',
            trigger
        );
    }

    // --------------------------------------------------------
    // 7. INSPECT PRODUCT VARIANT RELATIONSHIP
    // --------------------------------------------------------

    console.log('\n========== PRODUCT VARIANTS ==========\n');

    const variantColumns = db.pragma(
        'table_info(product_variants)'
    );

    console.table(
        variantColumns.map(column => ({
            column: column.name,
            type: column.type,
            not_null: column.notnull,
            primary_key: column.pk
        }))
    );

    console.log('\nPRODUCT VARIANT INDEXES:');

    console.table(
        db.pragma('index_list(product_variants)')
    );

    // --------------------------------------------------------
    // 8. INSPECT INVENTORY STRUCTURE
    // --------------------------------------------------------

    console.log('\n========== INVENTORY ==========\n');

    const inventoryColumns = db.pragma(
        'table_info(inventory)'
    );

    console.table(
        inventoryColumns.map(column => ({
            column: column.name,
            type: column.type,
            not_null: column.notnull,
            primary_key: column.pk
        }))
    );

    console.log('\nINVENTORY INDEXES:');

    console.table(
        db.pragma('index_list(inventory)')
    );

    // --------------------------------------------------------
    // 9. INSPECT NOTIFICATION TYPE CONSTRAINT
    // --------------------------------------------------------

    console.log('\n========== NOTIFICATIONS ==========\n');

    const notificationDefinition = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table'
          AND name = 'notifications'
    `).get();

    console.log(
        notificationDefinition
            ? notificationDefinition.sql
            : 'Notifications table not found.'
    );

    // --------------------------------------------------------
    // 10. INSPECT ALERT TABLE COLUMNS IF THEY EXIST
    // --------------------------------------------------------

    console.log('\n========== ALERT TABLE STRUCTURES ==========\n');

    for (const table of expectedTables) {
        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(table);

        if (exists) {
            console.log(`\n${table.toUpperCase()}:`);

            console.table(
                db.pragma(`table_info(${table})`).map(column => ({
                    column: column.name,
                    type: column.type,
                    not_null: column.notnull,
                    primary_key: column.pk
                }))
            );
        }
    }

    // --------------------------------------------------------
    // 11. DATABASE TABLE COUNT
    // --------------------------------------------------------

    console.log('\n========== DATABASE SUMMARY ==========\n');

    const tableCount = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
    `).get();

    console.log('TOTAL TABLES:', tableCount.total);

    const foreignKeyErrors = db.pragma(
        'foreign_key_check'
    );

    console.log('\nFOREIGN KEY CHECK:');

    console.log(
        foreignKeyErrors.length === 0
            ? 'PASS: No foreign key errors'
            : foreignKeyErrors
    );

    const integrity = db.pragma(
        'integrity_check'
    );

    console.log('\nDATABASE INTEGRITY:');

    console.log(integrity);

    console.log('\n============================================');
    console.log('MIGRATION 023 INSPECTION COMPLETED');
    console.log('READ-ONLY: NO DATABASE CHANGES MADE');
    console.log('============================================');

} catch (error) {
    console.error('\nINSPECTION FAILED:');
    console.error(error.message);
    process.exitCode = 1;

} finally {
    if (db) {
        db.close();
    }
}
