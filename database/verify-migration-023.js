
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'mehranautos.db');
const db = new Database(dbPath, { readonly: true });

let passed = 0;
let failed = 0;

function check(description, condition) {
    if (condition) {
        console.log(`PASS: ${description}`);
        passed++;
    } else {
        console.log(`FAIL: ${description}`);
        failed++;
    }
}

function getTableColumns(tableName) {
    return db.prepare(`PRAGMA table_info("${tableName}")`).all();
}

function getIndexes(tableName) {
    return db.prepare(`PRAGMA index_list("${tableName}")`).all();
}

function getTriggers(tableName) {
    return db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'trigger' AND tbl_name = ?
    `).all(tableName).map(row => row.name);
}

try {
    console.log('\n====================================');
    console.log('MIGRATION 023 VERIFICATION');
    console.log('====================================\n');

    // 1. Migration history
    const migration = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        WHERE version = ?
    `).get('023_product_stock_and_price_alerts');

    check('Migration 023 recorded in schema_migrations', !!migration);

    if (migration) {
        console.log('\nMIGRATION RECORD:');
        console.table([migration]);
    }

    // 2. Table existence
    const requiredTables = [
        'product_alerts',
        'product_alert_events'
    ];

    console.log('\n========== TABLE VERIFICATION ==========\n');

    for (const table of requiredTables) {
        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table' AND name = ?
        `).get(table);

        check(`Table exists: ${table}`, !!exists);
    }

    // 3. Product alerts columns
    console.log('\n========== PRODUCT_ALERTS COLUMNS ==========\n');

    const alertColumns = getTableColumns('product_alerts');

    const expectedAlertColumns = [
        'id',
        'user_id',
        'product_id',
        'variant_id',
        'alert_type',
        'baseline_price_paisa',
        'target_price_paisa',
        'status',
        'triggered_at',
        'expires_at',
        'created_at',
        'updated_at'
    ];

    for (const column of expectedAlertColumns) {
        check(
            `product_alerts column exists: ${column}`,
            alertColumns.some(item => item.name === column)
        );
    }

    console.log('\nPRODUCT_ALERTS STRUCTURE:');
    console.table(alertColumns);

    // 4. Product alert events columns
    console.log('\n========== PRODUCT_ALERT_EVENTS COLUMNS ==========\n');

    const eventColumns = getTableColumns('product_alert_events');

    const expectedEventColumns = [
        'id',
        'alert_id',
        'event_type',
        'event_data',
        'created_at'
    ];

    for (const column of expectedEventColumns) {
        check(
            `product_alert_events column exists: ${column}`,
            eventColumns.some(item => item.name === column)
        );
    }

    console.log('\nPRODUCT_ALERT_EVENTS STRUCTURE:');
    console.table(eventColumns);

    // 5. Index verification
    console.log('\n========== INDEX VERIFICATION ==========\n');

    const expectedIndexes = [
        ['product_alerts', 'idx_product_alerts_user_created'],
        ['product_alerts', 'idx_product_alerts_product'],
        ['product_alerts', 'idx_product_alerts_variant'],
        ['product_alerts', 'idx_product_alerts_active_stock'],
        ['product_alerts', 'idx_product_alerts_active_price'],
        ['product_alerts', 'idx_product_alerts_unique_active'],
        ['product_alert_events', 'idx_product_alert_events_alert']
    ];

    for (const [table, indexName] of expectedIndexes) {
        const indexes = getIndexes(table);

        check(
            `Index exists: ${indexName}`,
            indexes.some(index => index.name === indexName)
        );
    }

    // 6. Trigger verification
    console.log('\n========== TRIGGER VERIFICATION ==========\n');

    const expectedTriggers = [
        ['product_alert_events', 'prevent_product_alert_event_update'],
        ['product_alert_events', 'prevent_product_alert_event_delete']
    ];

    for (const [table, triggerName] of expectedTriggers) {
        check(
            `Trigger exists: ${triggerName}`,
            getTriggers(table).includes(triggerName)
        );
    }

    // 7. Foreign key verification
    console.log('\n========== FOREIGN KEY VERIFICATION ==========\n');

    const alertForeignKeys = db.prepare(`
        PRAGMA foreign_key_list(product_alerts)
    `).all();

    const eventForeignKeys = db.prepare(`
        PRAGMA foreign_key_list(product_alert_events)
    `).all();

    check(
        'product_alerts references users',
        alertForeignKeys.some(fk => fk.table === 'users')
    );

    check(
        'product_alerts references products',
        alertForeignKeys.some(fk => fk.table === 'products')
    );

    check(
        'product_alerts references product_variants',
        alertForeignKeys.some(fk => fk.table === 'product_variants')
    );

    check(
        'product_alert_events references product_alerts',
        eventForeignKeys.some(fk => fk.table === 'product_alerts')
    );

    console.log('\nPRODUCT_ALERTS FOREIGN KEYS:');
    console.table(alertForeignKeys);

    console.log('\nPRODUCT_ALERT_EVENTS FOREIGN KEYS:');
    console.table(eventForeignKeys);

    // 8. Unique active alert index
    console.log('\n========== UNIQUE ALERT INDEX ==========\n');

    const uniqueIndex = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'index'
          AND name = 'idx_product_alerts_unique_active'
    `).get();

    check(
        'Unique active alert index has SQL definition',
        !!uniqueIndex && !!uniqueIndex.sql
    );

    if (uniqueIndex) {
        console.log('\nUNIQUE INDEX SQL:');
        console.log(uniqueIndex.sql);
    }

    // 9. Event immutability triggers
    console.log('\n========== EVENT IMMUTABILITY ==========\n');

    const triggerDefinitions = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = 'product_alert_events'
    `).all();

    for (const trigger of triggerDefinitions) {
        console.log(`\n${trigger.name}:`);
        console.log(trigger.sql);
    }

    check(
        'Both event immutability triggers exist',
        triggerDefinitions.length === 2 &&
        triggerDefinitions.some(t => t.name === 'prevent_product_alert_event_update') &&
        triggerDefinitions.some(t => t.name === 'prevent_product_alert_event_delete')
    );

    // 10. Database integrity
    console.log('\n========== DATABASE INTEGRITY ==========\n');

    const foreignKeyErrors = db.pragma('foreign_key_check');
    check(
        'No foreign key violations',
        foreignKeyErrors.length === 0
    );

    const integrity = db.pragma('integrity_check');
    check(
        'SQLite integrity check is OK',
        integrity.length === 1 && integrity[0].integrity_check === 'ok'
    );

    // 11. Total table count
    console.log('\n========== DATABASE SUMMARY ==========\n');

    const tableCount = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
    `).get().total;

    console.log('TOTAL TABLES:', tableCount);

    check('Total table count is 87', tableCount === 87);

    // 12. Final result
    console.log('\n====================================');
    console.log('MIGRATION 023 VERIFICATION SUMMARY');
    console.log('====================================');

    console.log('PASSED:', passed);
    console.log('FAILED:', failed);
    console.log('TOTAL: ', passed + failed);

    if (failed === 0) {
        console.log('\nMIGRATION 023 VERIFICATION SUCCESSFUL');
    } else {
        console.log('\nMIGRATION 023 VERIFICATION FAILED');
    }

} catch (error) {
    console.error('\nVERIFICATION ERROR:');
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
