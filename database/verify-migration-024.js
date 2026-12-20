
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
    return db.prepare(
        `PRAGMA table_info("${tableName}")`
    ).all();
}

function getIndexes(tableName) {
    return db.prepare(
        `PRAGMA index_list("${tableName}")`
    ).all();
}

function getTriggers(tableName) {
    return db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = ?
    `).all(tableName).map(row => row.name);
}

try {
    console.log('\n====================================');
    console.log('MIGRATION 024 VERIFICATION');
    console.log('====================================\n');

    // ----------------------------------------------------
    // 1. MIGRATION HISTORY
    // ----------------------------------------------------

    console.log('========== MIGRATION HISTORY ==========\n');

    const migration = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        WHERE version = ?
    `).get('024_inventory_reservation_workflow');

    check(
        'Migration 024 recorded in schema_migrations',
        !!migration
    );

    if (migration) {
        console.log('\nMIGRATION RECORD:');
        console.table([migration]);
    }

    // ----------------------------------------------------
    // 2. TABLE EXISTENCE
    // ----------------------------------------------------

    console.log('\n========== TABLE VERIFICATION ==========\n');

    const requiredTables = [
        'stock_reservations',
        'stock_reservation_items',
        'stock_reservation_events'
    ];

    for (const table of requiredTables) {
        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(table);

        check(`Table exists: ${table}`, !!exists);
    }

    // ----------------------------------------------------
    // 3. STOCK_RESERVATIONS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== STOCK_RESERVATIONS COLUMNS ==========\n');

    const reservationColumns = getTableColumns(
        'stock_reservations'
    );

    const expectedReservationColumns = [
        'id',
        'order_id',
        'status',
        'created_at',
        'updated_at',
        'completed_at'
    ];

    for (const column of expectedReservationColumns) {
        check(
            `stock_reservations column exists: ${column}`,
            reservationColumns.some(item => item.name === column)
        );
    }

    console.log('\nSTOCK_RESERVATIONS STRUCTURE:');
    console.table(reservationColumns);

    // ----------------------------------------------------
    // 4. STOCK_RESERVATION_ITEMS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== STOCK_RESERVATION_ITEMS COLUMNS ==========\n');

    const itemColumns = getTableColumns(
        'stock_reservation_items'
    );

    const expectedItemColumns = [
        'id',
        'reservation_id',
        'order_id',
        'inventory_id',
        'order_item_id',
        'order_bundle_component_id',
        'product_id',
        'variant_id',
        'reserved_quantity',
        'dispatched_quantity',
        'released_quantity'
    ];

    for (const column of expectedItemColumns) {
        check(
            `stock_reservation_items column exists: ${column}`,
            itemColumns.some(item => item.name === column)
        );
    }

    console.log('\nSTOCK_RESERVATION_ITEMS STRUCTURE:');
    console.table(itemColumns);

    // ----------------------------------------------------
    // 5. STOCK_RESERVATION_EVENTS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== STOCK_RESERVATION_EVENTS COLUMNS ==========\n');

    const eventColumns = getTableColumns(
        'stock_reservation_events'
    );

    const expectedEventColumns = [
        'id',
        'reservation_id',
        'order_id',
        'reservation_item_id',
        'inventory_id',
        'shipment_id',
        'stock_movement_id',
        'event_type',
        'quantity',
        'reserved_quantity_before',
        'reserved_quantity_after',
        'physical_quantity_before',
        'physical_quantity_after',
        'event_data',
        'created_by',
        'created_at'
    ];

    for (const column of expectedEventColumns) {
        check(
            `stock_reservation_events column exists: ${column}`,
            eventColumns.some(item => item.name === column)
        );
    }

    console.log('\nSTOCK_RESERVATION_EVENTS STRUCTURE:');
    console.table(eventColumns);

    // ----------------------------------------------------
    // 6. INDEX VERIFICATION
    // ----------------------------------------------------

    console.log('\n========== INDEX VERIFICATION ==========\n');

    const expectedIndexes = [
        ['stock_reservations', 'idx_stock_reservations_id_order'],

        [
            'stock_reservation_items',
            'idx_stock_reservation_items_id_reservation'
        ],
        [
            'stock_reservation_items',
            'idx_stock_reservation_items_unique_source'
        ],
        [
            'stock_reservation_items',
            'idx_stock_reservation_items_inventory'
        ],
        [
            'stock_reservation_items',
            'idx_stock_reservation_items_order_item'
        ],
        [
            'stock_reservation_items',
            'idx_stock_reservation_items_bundle_component'
        ],

        [
            'stock_reservation_events',
            'idx_stock_reservation_events_reservation'
        ],
        [
            'stock_reservation_events',
            'idx_stock_reservation_events_item'
        ],
        [
            'stock_reservation_events',
            'idx_stock_reservation_events_shipment'
        ],
        [
            'stock_reservation_events',
            'idx_stock_reservation_events_inventory'
        ]
    ];

    for (const [table, indexName] of expectedIndexes) {
        const indexes = getIndexes(table);

        check(
            `Index exists: ${indexName}`,
            indexes.some(index => index.name === indexName)
        );
    }

    // ----------------------------------------------------
    // 7. TRIGGER VERIFICATION
    // ----------------------------------------------------

    console.log('\n========== TRIGGER VERIFICATION ==========\n');

    const expectedTriggers = [
        [
            'stock_reservation_items',
            'validate_stock_reservation_inventory_insert'
        ],
        [
            'stock_reservation_items',
            'validate_stock_reservation_inventory_update'
        ],
        [
            'stock_reservation_events',
            'prevent_stock_reservation_event_update'
        ],
        [
            'stock_reservation_events',
            'prevent_stock_reservation_event_delete'
        ]
    ];

    for (const [table, triggerName] of expectedTriggers) {
        check(
            `Trigger exists: ${triggerName}`,
            getTriggers(table).includes(triggerName)
        );
    }

    // ----------------------------------------------------
    // 8. FOREIGN KEY VERIFICATION
    // ----------------------------------------------------

    console.log('\n========== FOREIGN KEY VERIFICATION ==========\n');

    const reservationForeignKeys = db.prepare(`
        PRAGMA foreign_key_list(stock_reservations)
    `).all();

    const itemForeignKeys = db.prepare(`
        PRAGMA foreign_key_list(stock_reservation_items)
    `).all();

    const eventForeignKeys = db.prepare(`
        PRAGMA foreign_key_list(stock_reservation_events)
    `).all();

    check(
        'stock_reservations references orders',
        reservationForeignKeys.some(fk => fk.table === 'orders')
    );

    check(
        'stock_reservation_items references stock_reservations',
        itemForeignKeys.some(fk => fk.table === 'stock_reservations')
    );

    check(
        'stock_reservation_items references inventory',
        itemForeignKeys.some(fk => fk.table === 'inventory')
    );

    check(
        'stock_reservation_items references order_items',
        itemForeignKeys.some(fk => fk.table === 'order_items')
    );

    check(
        'stock_reservation_items references order_bundle_components',
        itemForeignKeys.some(fk => fk.table === 'order_bundle_components')
    );

    check(
        'stock_reservation_items references products',
        itemForeignKeys.some(fk => fk.table === 'products')
    );

    check(
        'stock_reservation_items references product_variants',
        itemForeignKeys.some(fk => fk.table === 'product_variants')
    );

    check(
        'stock_reservation_events references stock_reservations',
        eventForeignKeys.some(fk => fk.table === 'stock_reservations')
    );

    check(
        'stock_reservation_events references stock_reservation_items',
        eventForeignKeys.some(fk => fk.table === 'stock_reservation_items')
    );

    check(
        'stock_reservation_events references inventory',
        eventForeignKeys.some(fk => fk.table === 'inventory')
    );

    check(
        'stock_reservation_events references shipments',
        eventForeignKeys.some(fk => fk.table === 'shipments')
    );

    check(
        'stock_reservation_events references stock_movements',
        eventForeignKeys.some(fk => fk.table === 'stock_movements')
    );

    check(
        'stock_reservation_events references users',
        eventForeignKeys.some(fk => fk.table === 'users')
    );

    console.log('\nSTOCK_RESERVATIONS FOREIGN KEYS:');
    console.table(reservationForeignKeys);

    console.log('\nSTOCK_RESERVATION_ITEMS FOREIGN KEYS:');
    console.table(itemForeignKeys);

    console.log('\nSTOCK_RESERVATION_EVENTS FOREIGN KEYS:');
    console.table(eventForeignKeys);

    // ----------------------------------------------------
    // 9. EVENT IMMUTABILITY TRIGGERS
    // ----------------------------------------------------

    console.log('\n========== EVENT IMMUTABILITY ==========\n');

    const triggerDefinitions = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = 'stock_reservation_events'
        ORDER BY name
    `).all();

    for (const trigger of triggerDefinitions) {
        console.log(`\n${trigger.name}:`);
        console.log(trigger.sql);
    }

    check(
        'Both event immutability triggers exist',
        triggerDefinitions.length === 2 &&
        triggerDefinitions.some(
            t => t.name === 'prevent_stock_reservation_event_update'
        ) &&
        triggerDefinitions.some(
            t => t.name === 'prevent_stock_reservation_event_delete'
        )
    );

    // ----------------------------------------------------
    // 10. INVENTORY VALIDATION TRIGGERS
    // ----------------------------------------------------

    console.log('\n========== INVENTORY VALIDATION TRIGGERS ==========\n');

    const inventoryTriggerDefinitions = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = 'stock_reservation_items'
        ORDER BY name
    `).all();

    for (const trigger of inventoryTriggerDefinitions) {
        console.log(`\n${trigger.name}:`);
        console.log(trigger.sql);
    }

    check(
        'Both inventory validation triggers exist',
        inventoryTriggerDefinitions.length === 2 &&
        inventoryTriggerDefinitions.some(
            t => t.name === 'validate_stock_reservation_inventory_insert'
        ) &&
        inventoryTriggerDefinitions.some(
            t => t.name === 'validate_stock_reservation_inventory_update'
        )
    );

    // ----------------------------------------------------
    // 11. UNIQUE SOURCE INDEX
    // ----------------------------------------------------

    console.log('\n========== UNIQUE SOURCE INDEX ==========\n');

    const uniqueSourceIndex = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'index'
          AND name = 'idx_stock_reservation_items_unique_source'
    `).get();

    check(
        'Unique reservation source index has SQL definition',
        !!uniqueSourceIndex && !!uniqueSourceIndex.sql
    );

    if (uniqueSourceIndex) {
        console.log('\nUNIQUE SOURCE INDEX SQL:');
        console.log(uniqueSourceIndex.sql);
    }

    // ----------------------------------------------------
    // 12. DATABASE INTEGRITY
    // ----------------------------------------------------

    console.log('\n========== DATABASE INTEGRITY ==========\n');

    const foreignKeyErrors = db.pragma('foreign_key_check');

    check(
        'No foreign key violations',
        foreignKeyErrors.length === 0
    );

    if (foreignKeyErrors.length > 0) {
        console.table(foreignKeyErrors);
    }

    const integrity = db.pragma('integrity_check');

    check(
        'SQLite integrity check is OK',
        integrity.length === 1 &&
        integrity[0].integrity_check === 'ok'
    );

    // ----------------------------------------------------
    // 13. DATABASE SUMMARY
    // ----------------------------------------------------

    console.log('\n========== DATABASE SUMMARY ==========\n');

    const tableCount = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
    `).get().total;

    console.log('TOTAL TABLES:', tableCount);

    check(
        'Total table count is 90',
        tableCount === 90
    );

    // ----------------------------------------------------
    // 14. FINAL RESULT
    // ----------------------------------------------------

    console.log('\n====================================');
    console.log('MIGRATION 024 VERIFICATION SUMMARY');
    console.log('====================================');

    console.log('PASSED:', passed);
    console.log('FAILED:', failed);
    console.log('TOTAL: ', passed + failed);

    if (failed === 0) {
        console.log('\nMIGRATION 024 VERIFICATION SUCCESSFUL');
    } else {
        console.log('\nMIGRATION 024 VERIFICATION FAILED');
    }

} catch (error) {
    console.error('\nVERIFICATION ERROR:');
    console.error(error);
    process.exitCode = 1;

} finally {
    db.close();
}
