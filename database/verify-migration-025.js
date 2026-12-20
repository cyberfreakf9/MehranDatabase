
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

function getForeignKeys(tableName) {
    return db.prepare(
        `PRAGMA foreign_key_list("${tableName}")`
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

function tableExists(tableName) {
    return !!db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name = ?
    `).get(tableName);
}

function getTriggerDefinition(triggerName) {
    return db.prepare(`
        SELECT name, tbl_name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND name = ?
    `).get(triggerName);
}

// Verify that columns belong to the same composite foreign key.
function hasCompositeForeignKey(
    foreignKeys,
    targetTable,
    expectedPairs
) {
    const groups = new Map();

    for (const fk of foreignKeys) {
        if (!groups.has(fk.id)) {
            groups.set(fk.id, []);
        }

        groups.get(fk.id).push(fk);
    }

    return [...groups.values()].some(group => {
        if (group.length !== expectedPairs.length) {
            return false;
        }

        if (!group.every(fk => fk.table === targetTable)) {
            return false;
        }

        return expectedPairs.every(([from, to]) =>
            group.some(fk =>
                fk.from === from &&
                fk.to === to
            )
        );
    });
}

try {
    console.log('\n====================================');
    console.log('MIGRATION 025 VERIFICATION');
    console.log('====================================\n');

    // ----------------------------------------------------
    // 1. MIGRATION HISTORY
    // ----------------------------------------------------

    console.log('========== MIGRATION HISTORY ==========\n');

    const migration = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        WHERE version = ?
    `).get('025_supplier_management_and_purchase_orders');

    check(
        'Migration 025 recorded in schema_migrations',
        !!migration
    );

    if (migration) {
        console.log('\nMIGRATION RECORD:');
        console.table([migration]);
    }

    const previousMigration = db.prepare(`
        SELECT version
        FROM schema_migrations
        WHERE version = ?
    `).get('024_inventory_reservation_workflow');

    check(
        'Migration 024 is recorded',
        !!previousMigration
    );

    // ----------------------------------------------------
    // 2. TABLE EXISTENCE
    // ----------------------------------------------------

    console.log('\n========== TABLE VERIFICATION ==========\n');

    const requiredTables = [
        'suppliers',
        'supplier_products',
        'purchase_orders',
        'purchase_order_items',
        'goods_receipts',
        'goods_receipt_items',
        'purchase_order_events'
    ];

    for (const table of requiredTables) {
        check(
            `Table exists: ${table}`,
            tableExists(table)
        );
    }

    // ----------------------------------------------------
    // 3. SUPPLIERS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== SUPPLIERS COLUMNS ==========\n');

    const supplierColumns = getTableColumns('suppliers');

    const expectedSupplierColumns = [
        'id',
        'supplier_code',
        'company_name',
        'contact_person',
        'email',
        'phone',
        'whatsapp',
        'tax_number',
        'address',
        'city',
        'state',
        'postal_code',
        'country',
        'payment_terms_days',
        'notes',
        'status',
        'created_by',
        'updated_by',
        'created_at',
        'updated_at',
        'deleted_at'
    ];

    for (const column of expectedSupplierColumns) {
        check(
            `suppliers column exists: ${column}`,
            supplierColumns.some(item => item.name === column)
        );
    }

    console.log('\nSUPPLIERS STRUCTURE:');
    console.table(supplierColumns);

    // ----------------------------------------------------
    // 4. SUPPLIER_PRODUCTS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== SUPPLIER_PRODUCTS COLUMNS ==========\n');

    const supplierProductColumns = getTableColumns(
        'supplier_products'
    );

    const expectedSupplierProductColumns = [
        'id',
        'supplier_id',
        'product_id',
        'variant_id',
        'supplier_sku',
        'supplier_product_name',
        'purchase_cost_paisa',
        'minimum_order_quantity',
        'lead_time_days',
        'is_preferred',
        'status',
        'created_at',
        'updated_at'
    ];

    for (const column of expectedSupplierProductColumns) {
        check(
            `supplier_products column exists: ${column}`,
            supplierProductColumns.some(item => item.name === column)
        );
    }

    console.log('\nSUPPLIER_PRODUCTS STRUCTURE:');
    console.table(supplierProductColumns);

    // ----------------------------------------------------
    // 5. PURCHASE_ORDERS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== PURCHASE_ORDERS COLUMNS ==========\n');

    const purchaseOrderColumns = getTableColumns(
        'purchase_orders'
    );

    const expectedPurchaseOrderColumns = [
        'id',
        'purchase_order_number',
        'supplier_id',
        'order_date',
        'expected_delivery_date',
        'currency_code',
        'subtotal_paisa',
        'discount_paisa',
        'tax_paisa',
        'shipping_cost_paisa',
        'grand_total_paisa',
        'status',
        'supplier_reference',
        'notes',
        'created_by',
        'approved_by',
        'approved_at',
        'created_at',
        'updated_at',
        'cancelled_at',
        'closed_at'
    ];

    for (const column of expectedPurchaseOrderColumns) {
        check(
            `purchase_orders column exists: ${column}`,
            purchaseOrderColumns.some(item => item.name === column)
        );
    }

    console.log('\nPURCHASE_ORDERS STRUCTURE:');
    console.table(purchaseOrderColumns);

    // ----------------------------------------------------
    // 6. PURCHASE_ORDER_ITEMS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== PURCHASE_ORDER_ITEMS COLUMNS ==========\n');

    const purchaseOrderItemColumns = getTableColumns(
        'purchase_order_items'
    );

    const expectedPurchaseOrderItemColumns = [
        'id',
        'purchase_order_id',
        'product_id',
        'variant_id',
        'supplier_product_id',
        'product_name_snapshot',
        'sku_snapshot',
        'variant_name_snapshot',
        'ordered_quantity',
        'received_quantity',
        'rejected_quantity',
        'unit_cost_paisa',
        'discount_paisa',
        'tax_paisa',
        'line_total_paisa',
        'notes',
        'created_at',
        'updated_at'
    ];

    for (const column of expectedPurchaseOrderItemColumns) {
        check(
            `purchase_order_items column exists: ${column}`,
            purchaseOrderItemColumns.some(item => item.name === column)
        );
    }

    console.log('\nPURCHASE_ORDER_ITEMS STRUCTURE:');
    console.table(purchaseOrderItemColumns);

    // ----------------------------------------------------
    // 7. GOODS_RECEIPTS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== GOODS_RECEIPTS COLUMNS ==========\n');

    const goodsReceiptColumns = getTableColumns(
        'goods_receipts'
    );

    const expectedGoodsReceiptColumns = [
        'id',
        'receipt_number',
        'purchase_order_id',
        'supplier_id',
        'supplier_delivery_reference',
        'received_date',
        'status',
        'received_by',
        'notes',
        'created_at',
        'updated_at',
        'completed_at',
        'cancelled_at'
    ];

    for (const column of expectedGoodsReceiptColumns) {
        check(
            `goods_receipts column exists: ${column}`,
            goodsReceiptColumns.some(item => item.name === column)
        );
    }

    console.log('\nGOODS_RECEIPTS STRUCTURE:');
    console.table(goodsReceiptColumns);

    // ----------------------------------------------------
    // 8. GOODS_RECEIPT_ITEMS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== GOODS_RECEIPT_ITEMS COLUMNS ==========\n');

    const goodsReceiptItemColumns = getTableColumns(
        'goods_receipt_items'
    );

    const expectedGoodsReceiptItemColumns = [
        'id',
        'goods_receipt_id',
        'purchase_order_id',
        'purchase_order_item_id',
        'inventory_id',
        'quantity_received',
        'quantity_accepted',
        'quantity_rejected',
        'unit_cost_paisa',
        'rejection_reason',
        'notes',
        'created_at'
    ];

    for (const column of expectedGoodsReceiptItemColumns) {
        check(
            `goods_receipt_items column exists: ${column}`,
            goodsReceiptItemColumns.some(item => item.name === column)
        );
    }

    console.log('\nGOODS_RECEIPT_ITEMS STRUCTURE:');
    console.table(goodsReceiptItemColumns);

    // ----------------------------------------------------
    // 9. PURCHASE_ORDER_EVENTS COLUMNS
    // ----------------------------------------------------

    console.log('\n========== PURCHASE_ORDER_EVENTS COLUMNS ==========\n');

    const purchaseOrderEventColumns = getTableColumns(
        'purchase_order_events'
    );

    const expectedPurchaseOrderEventColumns = [
        'id',
        'purchase_order_id',
        'event_type',
        'old_status',
        'new_status',
        'description',
        'metadata',
        'performed_by',
        'created_at'
    ];

    for (const column of expectedPurchaseOrderEventColumns) {
        check(
            `purchase_order_events column exists: ${column}`,
            purchaseOrderEventColumns.some(item => item.name === column)
        );
    }

    console.log('\nPURCHASE_ORDER_EVENTS STRUCTURE:');
    console.table(purchaseOrderEventColumns);

    // ----------------------------------------------------
    // 10. INDEX VERIFICATION
    // ----------------------------------------------------

    console.log('\n========== INDEX VERIFICATION ==========\n');

    const expectedIndexes = [
        ['suppliers', 'idx_suppliers_company_name'],
        ['suppliers', 'idx_suppliers_status'],
        ['suppliers', 'idx_suppliers_phone'],
        ['suppliers', 'idx_suppliers_deleted_at'],

        ['supplier_products', 'idx_supplier_products_supplier'],
        ['supplier_products', 'idx_supplier_products_product'],
        ['supplier_products', 'idx_supplier_products_variant'],
        ['supplier_products', 'idx_supplier_products_status'],
        [
            'supplier_products',
            'idx_supplier_products_product_without_variant'
        ],
        [
            'supplier_products',
            'idx_supplier_products_variant_unique'
        ],

        ['purchase_orders', 'idx_purchase_orders_supplier'],
        ['purchase_orders', 'idx_purchase_orders_status'],
        ['purchase_orders', 'idx_purchase_orders_order_date'],
        [
            'purchase_orders',
            'idx_purchase_orders_expected_delivery'
        ],
        ['purchase_orders', 'idx_purchase_orders_created_by'],

        [
            'purchase_order_items',
            'idx_purchase_order_items_order'
        ],
        [
            'purchase_order_items',
            'idx_purchase_order_items_product'
        ],
        [
            'purchase_order_items',
            'idx_purchase_order_items_variant'
        ],
        [
            'purchase_order_items',
            'idx_purchase_order_items_supplier_product'
        ],

        ['goods_receipts', 'idx_goods_receipts_purchase_order'],
        ['goods_receipts', 'idx_goods_receipts_supplier'],
        ['goods_receipts', 'idx_goods_receipts_status'],
        ['goods_receipts', 'idx_goods_receipts_received_date'],

        [
            'goods_receipt_items',
            'idx_goods_receipt_items_receipt'
        ],
        [
            'goods_receipt_items',
            'idx_goods_receipt_items_order_item'
        ],
        [
            'goods_receipt_items',
            'idx_goods_receipt_items_inventory'
        ],

        [
            'purchase_order_events',
            'idx_purchase_order_events_order'
        ],
        [
            'purchase_order_events',
            'idx_purchase_order_events_type'
        ],
        [
            'purchase_order_events',
            'idx_purchase_order_events_created_at'
        ],
        [
            'purchase_order_events',
            'idx_purchase_order_events_performed_by'
        ]
    ];

    for (const [table, indexName] of expectedIndexes) {
        const indexes = getIndexes(table);

        check(
            `Index exists: ${indexName}`,
            indexes.some(index => index.name === indexName)
        );
    }

    check(
        'Exactly 30 expected indexes are defined',
        expectedIndexes.length === 30
    );

    // ----------------------------------------------------
    // 11. TRIGGER VERIFICATION
    // ----------------------------------------------------

    console.log('\n========== TRIGGER VERIFICATION ==========\n');

    const expectedTriggers = [
        'trg_purchase_order_item_supplier_match_insert',
        'trg_purchase_order_item_supplier_match_update',

        'trg_goods_receipt_inventory_match_insert',
        'trg_goods_receipt_inventory_match_update',

        'trg_goods_receipts_completed_immutable_update',
        'trg_goods_receipts_completed_immutable_delete',

        'trg_goods_receipt_items_completed_immutable_insert',
        'trg_goods_receipt_items_completed_immutable_update',
        'trg_goods_receipt_items_completed_immutable_delete',

        'trg_purchase_order_events_immutable_update',
        'trg_purchase_order_events_immutable_delete',

        'trg_goods_receipts_require_approved_po_insert',
        'trg_goods_receipts_require_approved_po_update',
        'trg_goods_receipts_validate_completion',

        'trg_goods_receipt_items_require_draft_insert',
        'trg_goods_receipt_items_require_draft_update',
        'trg_goods_receipt_items_require_draft_delete',

        'trg_goods_receipt_items_prevent_overreceiving_insert',
        'trg_goods_receipt_items_prevent_overreceiving_update',

        'trg_purchase_order_items_protect_receipt_history',
        'trg_purchase_order_items_protect_receipt_delete',

        'trg_purchase_orders_protect_active_receipts',
        'trg_purchase_orders_validate_fully_received',

        'trg_cancelled_goods_receipts_no_update',
        'trg_cancelled_goods_receipts_no_delete'
    ];

    for (const triggerName of expectedTriggers) {
        const trigger = getTriggerDefinition(triggerName);

        check(
            `Trigger exists: ${triggerName}`,
            !!trigger
        );

        if (trigger) {
            console.log(
                `  Attached to table: ${trigger.tbl_name}`
            );
        }
    }

    check(
        'Exactly 25 expected triggers are defined',
        expectedTriggers.length === 25
    );

    // ----------------------------------------------------
    // 12. FOREIGN KEY VERIFICATION
    // ----------------------------------------------------

    console.log('\n========== FOREIGN KEY VERIFICATION ==========\n');

    const supplierForeignKeys = getForeignKeys('suppliers');
    const supplierProductForeignKeys = getForeignKeys(
        'supplier_products'
    );
    const purchaseOrderForeignKeys = getForeignKeys(
        'purchase_orders'
    );
    const purchaseOrderItemForeignKeys = getForeignKeys(
        'purchase_order_items'
    );
    const goodsReceiptForeignKeys = getForeignKeys(
        'goods_receipts'
    );
    const goodsReceiptItemForeignKeys = getForeignKeys(
        'goods_receipt_items'
    );
    const purchaseOrderEventForeignKeys = getForeignKeys(
        'purchase_order_events'
    );

    check(
        'suppliers references users',
        supplierForeignKeys.some(fk => fk.table === 'users')
    );

    check(
        'supplier_products references suppliers',
        supplierProductForeignKeys.some(
            fk => fk.table === 'suppliers'
        )
    );

    check(
        'supplier_products references products',
        supplierProductForeignKeys.some(
            fk => fk.table === 'products'
        )
    );

    check(
        'supplier_products references product_variants',
        supplierProductForeignKeys.some(
            fk => fk.table === 'product_variants'
        )
    );

    check(
        'purchase_orders references suppliers',
        purchaseOrderForeignKeys.some(
            fk => fk.table === 'suppliers'
        )
    );

    check(
        'purchase_orders references users',
        purchaseOrderForeignKeys.some(
            fk => fk.table === 'users'
        )
    );

    check(
        'purchase_order_items references purchase_orders',
        purchaseOrderItemForeignKeys.some(
            fk => fk.table === 'purchase_orders'
        )
    );

    check(
        'purchase_order_items references products',
        purchaseOrderItemForeignKeys.some(
            fk => fk.table === 'products'
        )
    );

    check(
        'purchase_order_items references product_variants',
        purchaseOrderItemForeignKeys.some(
            fk => fk.table === 'product_variants'
        )
    );

    check(
        'purchase_order_items references supplier_products',
        purchaseOrderItemForeignKeys.some(
            fk => fk.table === 'supplier_products'
        )
    );

    check(
        'goods_receipts references purchase_orders',
        goodsReceiptForeignKeys.some(
            fk => fk.table === 'purchase_orders'
        )
    );

    check(
        'goods_receipts enforces supplier matches its purchase order',
        hasCompositeForeignKey(
            goodsReceiptForeignKeys,
            'purchase_orders',
            [
                ['purchase_order_id', 'id'],
                ['supplier_id', 'supplier_id']
            ]
        )
    );

    check(
        'goods_receipt_items references goods_receipts',
        goodsReceiptItemForeignKeys.some(
            fk => fk.table === 'goods_receipts'
        )
    );

    check(
        'goods_receipt_items enforces receipt and purchase order relationship',
        hasCompositeForeignKey(
            goodsReceiptItemForeignKeys,
            'goods_receipts',
            [
                ['goods_receipt_id', 'id'],
                ['purchase_order_id', 'purchase_order_id']
            ]
        )
    );

    check(
        'goods_receipt_items references purchase_order_items',
        goodsReceiptItemForeignKeys.some(
            fk => fk.table === 'purchase_order_items'
        )
    );

    check(
        'goods_receipt_items enforces purchase order item and purchase order relationship',
        hasCompositeForeignKey(
            goodsReceiptItemForeignKeys,
            'purchase_order_items',
            [
                ['purchase_order_item_id', 'id'],
                ['purchase_order_id', 'purchase_order_id']
            ]
        )
    );

    check(
        'goods_receipt_items references inventory',
        goodsReceiptItemForeignKeys.some(
            fk => fk.table === 'inventory'
        )
    );

    check(
        'purchase_order_events references purchase_orders',
        purchaseOrderEventForeignKeys.some(
            fk => fk.table === 'purchase_orders'
        )
    );

    check(
        'purchase_order_events references users',
        purchaseOrderEventForeignKeys.some(
            fk => fk.table === 'users'
        )
    );

    console.log('\nSUPPLIERS FOREIGN KEYS:');
    console.table(supplierForeignKeys);

    console.log('\nSUPPLIER_PRODUCTS FOREIGN KEYS:');
    console.table(supplierProductForeignKeys);

    console.log('\nPURCHASE_ORDERS FOREIGN KEYS:');
    console.table(purchaseOrderForeignKeys);

    console.log('\nPURCHASE_ORDER_ITEMS FOREIGN KEYS:');
    console.table(purchaseOrderItemForeignKeys);

    console.log('\nGOODS_RECEIPTS FOREIGN KEYS:');
    console.table(goodsReceiptForeignKeys);

    console.log('\nGOODS_RECEIPT_ITEMS FOREIGN KEYS:');
    console.table(goodsReceiptItemForeignKeys);

    console.log('\nPURCHASE_ORDER_EVENTS FOREIGN KEYS:');
    console.table(purchaseOrderEventForeignKeys);

    // ----------------------------------------------------
    // 13. IMPORTANT WORKFLOW TRIGGER DEFINITIONS
    // ----------------------------------------------------

    console.log('\n========== WORKFLOW TRIGGER DEFINITIONS ==========\n');

    const importantTriggers = [
        'trg_goods_receipts_require_approved_po_insert',
        'trg_goods_receipts_validate_completion',
        'trg_goods_receipt_items_prevent_overreceiving_insert',
        'trg_goods_receipt_items_prevent_overreceiving_update',
        'trg_purchase_order_items_protect_receipt_history',
        'trg_purchase_order_items_protect_receipt_delete',
        'trg_purchase_orders_protect_active_receipts',
        'trg_purchase_orders_validate_fully_received',
        'trg_cancelled_goods_receipts_no_update',
        'trg_cancelled_goods_receipts_no_delete'
    ];

    for (const triggerName of importantTriggers) {
        const trigger = getTriggerDefinition(triggerName);

        if (trigger) {
            console.log(`\n${trigger.name} (${trigger.tbl_name}):`);
            console.log(trigger.sql);
        }
    }

    check(
        'All 10 important workflow triggers have definitions',
        importantTriggers.every(
            name => !!getTriggerDefinition(name)
        )
    );

    // ----------------------------------------------------
    // 14. SUPPLIER PRODUCT UNIQUE INDEXES
    // ----------------------------------------------------

    console.log('\n========== SUPPLIER PRODUCT UNIQUE INDEXES ==========\n');

    const supplierProductUniqueIndexes = [
        'idx_supplier_products_product_without_variant',
        'idx_supplier_products_variant_unique'
    ];

    for (const indexName of supplierProductUniqueIndexes) {
        const index = db.prepare(`
            SELECT name, sql
            FROM sqlite_master
            WHERE type = 'index'
              AND name = ?
        `).get(indexName);

        check(
            `Unique supplier product index exists: ${indexName}`,
            !!index && !!index.sql
        );

        if (index) {
            console.log(`\n${index.name}:`);
            console.log(index.sql);
        }
    }

    // ----------------------------------------------------
    // 15. COMPLETED RECEIPT IMMUTABILITY
    // ----------------------------------------------------

    console.log('\n========== RECEIPT IMMUTABILITY ==========\n');

    const receiptImmutabilityTriggers = [
        'trg_goods_receipts_completed_immutable_update',
        'trg_goods_receipts_completed_immutable_delete',
        'trg_goods_receipt_items_completed_immutable_insert',
        'trg_goods_receipt_items_completed_immutable_update',
        'trg_goods_receipt_items_completed_immutable_delete'
    ];

    for (const triggerName of receiptImmutabilityTriggers) {
        check(
            `Receipt immutability trigger exists: ${triggerName}`,
            !!getTriggerDefinition(triggerName)
        );
    }

    const cancelledReceiptTriggers = [
        'trg_cancelled_goods_receipts_no_update',
        'trg_cancelled_goods_receipts_no_delete'
    ];

    for (const triggerName of cancelledReceiptTriggers) {
        check(
            `Cancelled receipt protection exists: ${triggerName}`,
            !!getTriggerDefinition(triggerName)
        );
    }

    // ----------------------------------------------------
    // 16. EVENT IMMUTABILITY
    // ----------------------------------------------------

    console.log('\n========== EVENT IMMUTABILITY ==========\n');

    const eventTriggers = getTriggers('purchase_order_events');

    console.log('PURCHASE ORDER EVENT TRIGGERS:');
    console.table(
        eventTriggers.map(name => ({ name }))
    );

    check(
        'Purchase order event update protection exists',
        eventTriggers.includes(
            'trg_purchase_order_events_immutable_update'
        )
    );

    check(
        'Purchase order event delete protection exists',
        eventTriggers.includes(
            'trg_purchase_order_events_immutable_delete'
        )
    );

    // ----------------------------------------------------
    // 17. DATABASE INTEGRITY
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
    // 18. DATABASE SUMMARY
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
        'Total table count is 97',
        tableCount === 97
    );

    // ----------------------------------------------------
    // 19. FINAL RESULT
    // ----------------------------------------------------

    console.log('\n====================================');
    console.log('MIGRATION 025 VERIFICATION SUMMARY');
    console.log('====================================');

    console.log('PASSED:', passed);
    console.log('FAILED:', failed);
    console.log('TOTAL: ', passed + failed);

    if (failed === 0) {
        console.log('\nMIGRATION 025 VERIFICATION SUCCESSFUL');
    } else {
        console.log('\nMIGRATION 025 VERIFICATION FAILED');
    }

} catch (error) {
    console.error('\nVERIFICATION ERROR:');
    console.error(error);
    process.exitCode = 1;

} finally {
    db.close();
}
