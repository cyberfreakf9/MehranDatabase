
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const migrationPath = path.join(
    __dirname,
    'migrations',
    '025_supplier_management_and_purchase_orders.sql'
);

let db;
let passed = 0;
let failed = 0;

function test(name, callback) {
    try {
        callback();
        passed++;
        console.log(`PASS: ${name}`);
    } catch (error) {
        failed++;
        console.error(`FAIL: ${name}`);
        console.error(`      ${error.message}`);
    }
}

function expectFailure(callback) {
    let failedAsExpected = false;

    try {
        callback();
    } catch {
        failedAsExpected = true;
    }

    if (!failedAsExpected) {
        throw new Error('Expected operation to fail, but it succeeded.');
    }
}

function tableExists(name) {
    return !!db.prepare(`
        SELECT 1
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
    `).get(name);
}

function insertSupplier(code, company = 'Test Supplier') {
    return db.prepare(`
        INSERT INTO suppliers (supplier_code, company_name)
        VALUES (?, ?)
    `).run(code, company).lastInsertRowid;
}

function insertPurchaseOrder(supplierId, number) {
    return db.prepare(`
        INSERT INTO purchase_orders (
            purchase_order_number,
            supplier_id
        )
        VALUES (?, ?)
    `).run(number, supplierId).lastInsertRowid;
}

function approvePurchaseOrder(orderId) {
    db.prepare(`
        UPDATE purchase_orders
        SET
            status = 'approved',
            approved_by = 1,
            approved_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(orderId);
}

function insertPurchaseOrderItem(
    orderId,
    productId,
    variantId,
    sku,
    quantity = 10,
    cost = 10000,
    supplierProductId = null
) {
    return db.prepare(`
        INSERT INTO purchase_order_items (
            purchase_order_id,
            product_id,
            variant_id,
            supplier_product_id,
            product_name_snapshot,
            sku_snapshot,
            variant_name_snapshot,
            ordered_quantity,
            unit_cost_paisa,
            line_total_paisa
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
        orderId,
        productId,
        variantId,
        supplierProductId,
        `Test Product ${productId}`,
        sku,
        variantId === null ? null : 'Test Variant',
        quantity,
        cost,
        quantity * cost
    ).lastInsertRowid;
}

function insertGoodsReceipt(orderId, supplierId, number) {
    return db.prepare(`
        INSERT INTO goods_receipts (
            receipt_number,
            purchase_order_id,
            supplier_id,
            received_by
        )
        VALUES (?, ?, ?, 1)
    `).run(number, orderId, supplierId).lastInsertRowid;
}

function insertReceiptItem(
    receiptId,
    orderId,
    orderItemId,
    inventoryId,
    received = 5,
    accepted = 5,
    rejected = 0
) {
    return db.prepare(`
        INSERT INTO goods_receipt_items (
            goods_receipt_id,
            purchase_order_id,
            purchase_order_item_id,
            inventory_id,
            quantity_received,
            quantity_accepted,
            quantity_rejected,
            unit_cost_paisa,
            rejection_reason
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, 10000, ?)
    `).run(
        receiptId,
        orderId,
        orderItemId,
        inventoryId,
        received,
        accepted,
        rejected,
        rejected > 0 ? 'Damaged goods' : null
    ).lastInsertRowid;
}

function createSupplierProduct(supplierId, productId, variantId = null) {
    return db.prepare(`
        INSERT INTO supplier_products (
            supplier_id,
            product_id,
            variant_id,
            purchase_cost_paisa
        )
        VALUES (?, ?, ?, 10000)
    `).run(supplierId, productId, variantId).lastInsertRowid;
}

try {
    console.log('\nMIGRATION 025 TESTS');
    console.log('====================\n');

    if (!fs.existsSync(migrationPath)) {
        throw new Error(`Migration SQL file not found: ${migrationPath}`);
    }

    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

    db = new Database(':memory:');
    db.pragma('foreign_keys = ON');

    // --------------------------------------------------------
    // Minimal prerequisite schema.
    // --------------------------------------------------------

    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY,
            full_name TEXT NOT NULL
        );

        CREATE TABLE products (
            id INTEGER PRIMARY KEY,
            name TEXT NOT NULL
        );

        CREATE TABLE product_variants (
            id INTEGER PRIMARY KEY,
            product_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            UNIQUE (id, product_id),
            FOREIGN KEY (product_id)
                REFERENCES products(id)
        );

        CREATE TABLE inventory (
            id INTEGER PRIMARY KEY,
            product_id INTEGER,
            variant_id INTEGER,
            FOREIGN KEY (product_id)
                REFERENCES products(id),
            FOREIGN KEY (variant_id)
                REFERENCES product_variants(id)
        );

        INSERT INTO users (id, full_name)
        VALUES (1, 'Test Admin'), (2, 'Test Staff');

        INSERT INTO products (id, name)
        VALUES
            (1, 'Test Product One'),
            (2, 'Test Product Two');

        INSERT INTO product_variants (id, product_id, name)
        VALUES (10, 1, 'Variant One');

        INSERT INTO inventory (id, product_id, variant_id)
        VALUES
            (100, 1, NULL),
            (101, NULL, 10),
            (102, 2, NULL);
    `);

    // --------------------------------------------------------
    // Apply migration in memory.
    // --------------------------------------------------------

    test('Migration 025 SQL executes successfully', () => {
        db.exec(migrationSQL);
    });

    if (failed > 0) {
        throw new Error('Migration SQL execution failed. Remaining tests stopped.');
    }

    // --------------------------------------------------------
    // Table existence.
    // --------------------------------------------------------

    const expectedTables = [
        'suppliers',
        'supplier_products',
        'purchase_orders',
        'purchase_order_items',
        'goods_receipts',
        'goods_receipt_items',
        'purchase_order_events'
    ];

    for (const table of expectedTables) {
        test(`Table ${table} exists`, () => {
            if (!tableExists(table)) {
                throw new Error(`Missing table: ${table}`);
            }
        });
    }

    // --------------------------------------------------------
    // Index and trigger existence.
    // --------------------------------------------------------

    test('Migration indexes were created', () => {
        const result = db.prepare(`
            SELECT COUNT(*) AS count
            FROM sqlite_master
            WHERE type = 'index'
              AND name NOT LIKE 'sqlite_%'
              AND tbl_name IN (
                  'suppliers',
                  'supplier_products',
                  'purchase_orders',
                  'purchase_order_items',
                  'goods_receipts',
                  'goods_receipt_items',
                  'purchase_order_events'
              )
        `).get();

        if (result.count < 20) {
            throw new Error(`Expected at least 20 indexes, found ${result.count}`);
        }
    });

    test('Migration triggers were created', () => {
        const result = db.prepare(`
            SELECT COUNT(*) AS count
            FROM sqlite_master
            WHERE type = 'trigger'
        `).get();

        if (result.count < 20) {
            throw new Error(`Expected at least 20 triggers, found ${result.count}`);
        }
    });

    // --------------------------------------------------------
    // Supplier tests.
    // --------------------------------------------------------

    const supplier1 = insertSupplier('SUP-001', 'Supplier One');
    const supplier2 = insertSupplier('SUP-002', 'Supplier Two');

    test('Supplier can be created', () => {
        const supplier = db.prepare(`
            SELECT * FROM suppliers WHERE id = ?
        `).get(supplier1);

        if (!supplier || supplier.company_name !== 'Supplier One') {
            throw new Error('Supplier record was not saved correctly.');
        }
    });

    test('Duplicate supplier code is rejected', () => {
        expectFailure(() => insertSupplier('SUP-001'));
    });

    test('Blank supplier code is rejected', () => {
        expectFailure(() => insertSupplier('   '));
    });

    test('Blank supplier company name is rejected', () => {
        expectFailure(() => insertSupplier('SUP-BLANK', '   '));
    });

    test('Negative supplier payment terms are rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO suppliers (
                    supplier_code,
                    company_name,
                    payment_terms_days
                )
                VALUES ('SUP-NEG', 'Negative Terms', -1)
            `).run();
        });
    });

    test('Invalid supplier status is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE suppliers
                SET status = 'unknown'
                WHERE id = ?
            `).run(supplier1);
        });
    });

    // --------------------------------------------------------
    // Supplier product tests.
    // --------------------------------------------------------

    const supplierProduct1 = createSupplierProduct(supplier1, 1, null);
    const supplierVariantProduct = createSupplierProduct(supplier1, 1, 10);

    test('Supplier product can reference a normal product', () => {
        const row = db.prepare(`
            SELECT * FROM supplier_products WHERE id = ?
        `).get(supplierProduct1);

        if (!row || row.product_id !== 1 || row.variant_id !== null) {
            throw new Error('Normal supplier product relationship failed.');
        }
    });

    test('Supplier product can reference a matching variant', () => {
        const row = db.prepare(`
            SELECT * FROM supplier_products WHERE id = ?
        `).get(supplierVariantProduct);

        if (!row || row.variant_id !== 10) {
            throw new Error('Variant supplier product relationship failed.');
        }
    });

    test('Duplicate supplier product without variant is rejected', () => {
        expectFailure(() => createSupplierProduct(supplier1, 1, null));
    });

    test('Duplicate supplier variant product is rejected', () => {
        expectFailure(() => createSupplierProduct(supplier1, 1, 10));
    });

    test('Same product can have a different supplier', () => {
        const id = createSupplierProduct(supplier2, 1, null);

        if (!id) {
            throw new Error('Second supplier could not supply the product.');
        }
    });

    test('Negative supplier purchase cost is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO supplier_products (
                    supplier_id,
                    product_id,
                    purchase_cost_paisa
                )
                VALUES (?, 2, -1)
            `).run(supplier1);
        });
    });

    // --------------------------------------------------------
    // Purchase order tests.
    // --------------------------------------------------------

    const order1 = insertPurchaseOrder(supplier1, 'PO-TEST-001');

    test('Purchase order can be created', () => {
        const row = db.prepare(`
            SELECT * FROM purchase_orders WHERE id = ?
        `).get(order1);

        if (!row || row.status !== 'draft') {
            throw new Error('Purchase order was not created correctly.');
        }
    });

    test('Duplicate purchase order number is rejected', () => {
        expectFailure(() => insertPurchaseOrder(supplier1, 'PO-TEST-001'));
    });

    test('Purchase order requires an existing supplier', () => {
        expectFailure(() => insertPurchaseOrder(99999, 'PO-INVALID'));
    });

    test('Invalid purchase order status is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_orders
                SET status = 'unknown'
                WHERE id = ?
            `).run(order1);
        });
    });

    test('Negative purchase order tax is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_orders
                SET tax_paisa = -1
                WHERE id = ?
            `).run(order1);
        });
    });

    test('Incorrect purchase order total is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_orders
                SET grand_total_paisa = 100
                WHERE id = ?
            `).run(order1);
        });
    });

    test('Cancelled purchase order requires cancellation timestamp', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_orders
                SET status = 'cancelled'
                WHERE id = ?
            `).run(order1);
        });
    });

    // --------------------------------------------------------
    // Purchase order item tests.
    // --------------------------------------------------------

    const orderItem1 = insertPurchaseOrderItem(
        order1,
        1,
        null,
        'SKU-ONE',
        10,
        10000,
        supplierProduct1
    );

    test('Purchase order item can be created', () => {
        const row = db.prepare(`
            SELECT * FROM purchase_order_items WHERE id = ?
        `).get(orderItem1);

        if (!row || row.ordered_quantity !== 10) {
            throw new Error('Purchase order item was not saved.');
        }
    });

    test('Purchase order item accepts matching supplier product', () => {
        const row = db.prepare(`
            SELECT supplier_product_id
            FROM purchase_order_items
            WHERE id = ?
        `).get(orderItem1);

        if (row.supplier_product_id !== supplierProduct1) {
            throw new Error('Supplier product reference mismatch.');
        }
    });

    test('Supplier product from another supplier is rejected', () => {
        const otherSupplierProduct = createSupplierProduct(supplier2, 2, null);

        expectFailure(() => {
            insertPurchaseOrderItem(
                order1,
                2,
                null,
                'SKU-WRONG',
                5,
                10000,
                otherSupplierProduct
            );
        });
    });

    test('Mismatched product and variant is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO purchase_order_items (
                    purchase_order_id,
                    product_id,
                    variant_id,
                    product_name_snapshot,
                    sku_snapshot,
                    ordered_quantity,
                    unit_cost_paisa,
                    line_total_paisa
                )
                VALUES (?, 2, 10, 'Wrong Product', 'WRONG', 1, 100, 100)
            `).run(order1);
        });
    });

    test('Received quantity cannot exceed ordered quantity', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_order_items
                SET received_quantity = 11
                WHERE id = ?
            `).run(orderItem1);
        });
    });

    test('Rejected quantity cannot exceed received quantity', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_order_items
                SET rejected_quantity = 1
                WHERE id = ?
            `).run(orderItem1);
        });
    });

    test('Purchase item incorrect line total is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO purchase_order_items (
                    purchase_order_id,
                    product_id,
                    product_name_snapshot,
                    sku_snapshot,
                    ordered_quantity,
                    unit_cost_paisa,
                    line_total_paisa
                )
                VALUES (?, 2, 'Product Two', 'SKU-TWO', 2, 1000, 100)
            `).run(order1);
        });
    });

    // --------------------------------------------------------
    // Receipt eligibility tests.
    // --------------------------------------------------------

    test('Draft purchase order cannot receive goods', () => {
        expectFailure(() => {
            insertGoodsReceipt(order1, supplier1, 'GR-DRAFT-REJECTED');
        });
    });

    approvePurchaseOrder(order1);

    test('Purchase order can be approved', () => {
        const row = db.prepare(`
            SELECT status, approved_by, approved_at
            FROM purchase_orders
            WHERE id = ?
        `).get(order1);

        if (
            row.status !== 'approved'
            || row.approved_by !== 1
            || !row.approved_at
        ) {
            throw new Error('Purchase order approval failed.');
        }
    });

    // --------------------------------------------------------
    // Goods receipt tests.
    // --------------------------------------------------------

    const receipt1 = insertGoodsReceipt(order1, supplier1, 'GR-TEST-001');

    test('Goods receipt can be created', () => {
        const row = db.prepare(`
            SELECT * FROM goods_receipts WHERE id = ?
        `).get(receipt1);

        if (!row || row.status !== 'draft') {
            throw new Error('Goods receipt was not created correctly.');
        }
    });

    test('Goods receipt must match purchase order supplier', () => {
        expectFailure(() => {
            insertGoodsReceipt(order1, supplier2, 'GR-WRONG-SUPPLIER');
        });
    });

    test('Goods receipt requires an existing receiving user', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO goods_receipts (
                    receipt_number,
                    purchase_order_id,
                    supplier_id,
                    received_by
                )
                VALUES ('GR-INVALID-USER', ?, ?, 99999)
            `).run(order1, supplier1);
        });
    });

    test('Completed goods receipt requires completed timestamp', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE goods_receipts
                SET status = 'completed'
                WHERE id = ?
            `).run(receipt1);
        });
    });

    // --------------------------------------------------------
    // Goods receipt item tests.
    // --------------------------------------------------------

    const receiptItem1 = insertReceiptItem(
        receipt1,
        order1,
        orderItem1,
        100,
        5,
        4,
        1
    );

    test('Goods receipt item can be created', () => {
        const row = db.prepare(`
            SELECT * FROM goods_receipt_items WHERE id = ?
        `).get(receiptItem1);

        if (!row || row.quantity_accepted !== 4) {
            throw new Error('Goods receipt item was not saved correctly.');
        }
    });

    test('Receipt item accepted and rejected quantities add up', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO goods_receipt_items (
                    goods_receipt_id,
                    purchase_order_id,
                    purchase_order_item_id,
                    inventory_id,
                    quantity_received,
                    quantity_accepted,
                    quantity_rejected,
                    unit_cost_paisa
                )
                VALUES (?, ?, ?, 100, 5, 3, 1, 10000)
            `).run(receipt1, order1, orderItem1);
        });
    });

    test('Rejected quantity requires a reason', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO goods_receipt_items (
                    goods_receipt_id,
                    purchase_order_id,
                    purchase_order_item_id,
                    inventory_id,
                    quantity_received,
                    quantity_accepted,
                    quantity_rejected,
                    unit_cost_paisa
                )
                VALUES (?, ?, ?, 100, 5, 4, 1, 10000)
            `).run(receipt1, order1, orderItem1);
        });
    });

    // --------------------------------------------------------
    // Multiple partial receipt tests.
    // --------------------------------------------------------

    const receipt2 = insertGoodsReceipt(order1, supplier1, 'GR-TEST-SECOND');

    const receiptItem2 = insertReceiptItem(
        receipt2,
        order1,
        orderItem1,
        100,
        5,
        5,
        0
    );

    test('Multiple partial receipts can reach ordered quantity', () => {
        const row = db.prepare(`
            SELECT SUM(gri.quantity_received) AS total
            FROM goods_receipt_items gri
            INNER JOIN goods_receipts gr
                ON gr.id = gri.goods_receipt_id
            WHERE gri.purchase_order_item_id = ?
              AND gr.status IN ('draft', 'completed')
        `).get(orderItem1);

        if (row.total !== 10) {
            throw new Error(`Expected total received 10, found ${row.total}`);
        }
    });

    const receipt3 = insertGoodsReceipt(order1, supplier1, 'GR-TEST-THIRD');

    test('Over-receiving across multiple receipts is rejected', () => {
        expectFailure(() => {
            insertReceiptItem(receipt3, order1, orderItem1, 100, 1, 1, 0);
        });
    });

    test('Updating receipt quantity cannot cause over-receiving', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE goods_receipt_items
                SET quantity_received = 6,
                    quantity_accepted = 6
                WHERE id = ?
            `).run(receiptItem2);
        });
    });

    // --------------------------------------------------------
    // Receipt item and inventory matching tests.
    // --------------------------------------------------------

    test('Receipt inventory must match the purchase product', () => {
        const order2 = insertPurchaseOrder(supplier1, 'PO-TEST-002');

        const item2 = insertPurchaseOrderItem(
            order2,
            2,
            null,
            'SKU-TWO',
            5,
            10000
        );

        approvePurchaseOrder(order2);

        const receipt = insertGoodsReceipt(order2, supplier1, 'GR-TEST-002');

        expectFailure(() => {
            insertReceiptItem(receipt, order2, item2, 100, 1, 1, 0);
        });
    });

    test('Receipt variant must match variant inventory', () => {
        const variantOrder = insertPurchaseOrder(
            supplier1,
            'PO-TEST-VARIANT'
        );

        const variantItem = insertPurchaseOrderItem(
            variantOrder,
            1,
            10,
            'SKU-VARIANT',
            5,
            10000,
            supplierVariantProduct
        );

        approvePurchaseOrder(variantOrder);

        const variantReceipt = insertGoodsReceipt(
            variantOrder,
            supplier1,
            'GR-TEST-VARIANT'
        );

        expectFailure(() => {
            insertReceiptItem(
                variantReceipt,
                variantOrder,
                variantItem,
                100,
                1,
                1,
                0
            );
        });

        const validReceiptItem = insertReceiptItem(
            variantReceipt,
            variantOrder,
            variantItem,
            101,
            1,
            1,
            0
        );

        if (!validReceiptItem) {
            throw new Error('Matching variant inventory was rejected.');
        }
    });

    test('Receipt item must reference the same purchase order', () => {
        const order2 = insertPurchaseOrder(supplier1, 'PO-TEST-003');

        const item2 = insertPurchaseOrderItem(
            order2,
            2,
            null,
            'SKU-THREE',
            5,
            10000
        );

        approvePurchaseOrder(order2);

        expectFailure(() => {
            db.prepare(`
                INSERT INTO goods_receipt_items (
                    goods_receipt_id,
                    purchase_order_id,
                    purchase_order_item_id,
                    inventory_id,
                    quantity_received,
                    quantity_accepted,
                    quantity_rejected,
                    unit_cost_paisa
                )
                VALUES (?, ?, ?, 102, 1, 1, 0, 10000)
            `).run(receipt1, order2, item2);
        });
    });

    // --------------------------------------------------------
    // Purchase order item history protection.
    // --------------------------------------------------------

    test('Purchase order item identity cannot change after receipt history exists', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_order_items
                SET product_name_snapshot = 'Changed product'
                WHERE id = ?
            `).run(orderItem1);
        });
    });

    test('Purchase order item ordered quantity cannot change after receipt history exists', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_order_items
                SET ordered_quantity = 20,
                    line_total_paisa = 200000
                WHERE id = ?
            `).run(orderItem1);
        });
    });

    test('Purchase order item receipt counters remain updateable', () => {
        db.prepare(`
            UPDATE purchase_order_items
            SET received_quantity = 10,
                rejected_quantity = 1
            WHERE id = ?
        `).run(orderItem1);

        const row = db.prepare(`
            SELECT received_quantity, rejected_quantity
            FROM purchase_order_items
            WHERE id = ?
        `).get(orderItem1);

        if (
            row.received_quantity !== 10
            || row.rejected_quantity !== 1
        ) {
            throw new Error('Receipt counters could not be updated.');
        }
    });

    test('Purchase order item with receipt history cannot be deleted', () => {
        expectFailure(() => {
            db.prepare(`
                DELETE FROM purchase_order_items
                WHERE id = ?
            `).run(orderItem1);
        });
    });

    // --------------------------------------------------------
    // Receipt completion and immutability tests.
    // --------------------------------------------------------

    test('Draft goods receipt can be completed', () => {
        db.prepare(`
            UPDATE goods_receipts
            SET
                status = 'completed',
                completed_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(receipt1);

        const row = db.prepare(`
            SELECT status, completed_at
            FROM goods_receipts
            WHERE id = ?
        `).get(receipt1);

        if (row.status !== 'completed' || !row.completed_at) {
            throw new Error('Receipt completion failed.');
        }
    });

    test('Completed goods receipt cannot be updated', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE goods_receipts
                SET notes = 'Changed after completion'
                WHERE id = ?
            `).run(receipt1);
        });
    });

    test('Completed goods receipt cannot be deleted', () => {
        expectFailure(() => {
            db.prepare(`
                DELETE FROM goods_receipts
                WHERE id = ?
            `).run(receipt1);
        });
    });

    test('Cannot add items to completed goods receipt', () => {
        expectFailure(() => {
            insertReceiptItem(receipt1, order1, orderItem1, 100, 1, 1, 0);
        });
    });

    test('Completed goods receipt items cannot be updated', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE goods_receipt_items
                SET notes = 'Changed'
                WHERE id = ?
            `).run(receiptItem1);
        });
    });

    test('Completed goods receipt items cannot be deleted', () => {
        expectFailure(() => {
            db.prepare(`
                DELETE FROM goods_receipt_items
                WHERE id = ?
            `).run(receiptItem1);
        });
    });

    test('Receipt without items cannot be completed', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE goods_receipts
                SET
                    status = 'completed',
                    completed_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(receipt3);
        });
    });

    // --------------------------------------------------------
    // Purchase order full-receipt validation.
    // --------------------------------------------------------

    const incompleteOrder = insertPurchaseOrder(
        supplier1,
        'PO-TEST-INCOMPLETE'
    );

    const incompleteOrderItem = insertPurchaseOrderItem(
        incompleteOrder,
        2,
        null,
        'SKU-INCOMPLETE',
        5,
        10000
    );

    approvePurchaseOrder(incompleteOrder);

    test('Purchase order cannot be fully received with incomplete items', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_orders
                SET status = 'fully_received'
                WHERE id = ?
            `).run(incompleteOrder);
        });
    });

    // --------------------------------------------------------
    // Corrected purchase order closing and cancellation tests.
    // --------------------------------------------------------

    test('Completed receipt prevents purchase order cancellation', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_orders
                SET
                    status = 'cancelled',
                    cancelled_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(order1);
        });
    });

    test('Draft receipt prevents purchase order closure', () => {
        const draftCloseOrder = insertPurchaseOrder(
            supplier1,
            'PO-TEST-DRAFT-CLOSE'
        );

        approvePurchaseOrder(draftCloseOrder);

        insertGoodsReceipt(
            draftCloseOrder,
            supplier1,
            'GR-TEST-DRAFT-CLOSE'
        );

        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_orders
                SET
                    status = 'closed',
                    closed_at = CURRENT_TIMESTAMP
                WHERE id = ?
            `).run(draftCloseOrder);
        });
    });

    test('Completed partial receipt can be followed by another completed receipt', () => {
        db.prepare(`
            UPDATE goods_receipts
            SET
                status = 'completed',
                completed_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(receipt2);

        const row = db.prepare(`
            SELECT status
            FROM goods_receipts
            WHERE id = ?
        `).get(receipt2);

        if (row.status !== 'completed') {
            throw new Error('Second receipt could not be completed.');
        }
    });

    test('Draft receipt can be cancelled', () => {
        db.prepare(`
            UPDATE goods_receipts
            SET
                status = 'cancelled',
                cancelled_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(receipt3);

        const row = db.prepare(`
            SELECT status, cancelled_at
            FROM goods_receipts
            WHERE id = ?
        `).get(receipt3);

        if (row.status !== 'cancelled' || !row.cancelled_at) {
            throw new Error('Draft receipt could not be cancelled.');
        }
    });

    test('Cancelled goods receipt cannot be updated', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE goods_receipts
                SET notes = 'Attempted modification'
                WHERE id = ?
            `).run(receipt3);
        });
    });

    test('Cancelled goods receipt cannot be deleted', () => {
        expectFailure(() => {
            db.prepare(`
                DELETE FROM goods_receipts
                WHERE id = ?
            `).run(receipt3);
        });
    });

    test('Fully received purchase order can be marked fully received', () => {
        db.prepare(`
            UPDATE purchase_orders
            SET status = 'fully_received'
            WHERE id = ?
        `).run(order1);

        const row = db.prepare(`
            SELECT status
            FROM purchase_orders
            WHERE id = ?
        `).get(order1);

        if (row.status !== 'fully_received') {
            throw new Error('Purchase order could not be marked fully received.');
        }
    });

    test('Fully received purchase order with completed receipts can be closed', () => {
        db.prepare(`
            UPDATE purchase_orders
            SET
                status = 'closed',
                closed_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(order1);

        const row = db.prepare(`
            SELECT status, closed_at
            FROM purchase_orders
            WHERE id = ?
        `).get(order1);

        if (row.status !== 'closed' || !row.closed_at) {
            throw new Error('Fully received purchase order could not be closed.');
        }
    });

    // --------------------------------------------------------
    // Cancelled receipt on a separate purchase order.
    // --------------------------------------------------------

    const cancelledReceiptOrder = insertPurchaseOrder(
        supplier1,
        'PO-TEST-CANCELLED-RECEIPT'
    );

    approvePurchaseOrder(cancelledReceiptOrder);

    const cancelledReceipt = insertGoodsReceipt(
        cancelledReceiptOrder,
        supplier1,
        'GR-TEST-CANCELLED'
    );

    test('A draft goods receipt can be cancelled with a timestamp', () => {
        db.prepare(`
            UPDATE goods_receipts
            SET
                status = 'cancelled',
                cancelled_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(cancelledReceipt);

        const row = db.prepare(`
            SELECT status, cancelled_at
            FROM goods_receipts
            WHERE id = ?
        `).get(cancelledReceipt);

        if (row.status !== 'cancelled' || !row.cancelled_at) {
            throw new Error('Goods receipt cancellation failed.');
        }
    });

    test('Cancelled receipt cannot be changed back to draft', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE goods_receipts
                SET
                    status = 'draft',
                    cancelled_at = NULL
                WHERE id = ?
            `).run(cancelledReceipt);
        });
    });

    test('Cancelled receipt cannot be deleted', () => {
        expectFailure(() => {
            db.prepare(`
                DELETE FROM goods_receipts
                WHERE id = ?
            `).run(cancelledReceipt);
        });
    });

    // --------------------------------------------------------
    // Purchase order event history tests.
    // --------------------------------------------------------

    const eventId = db.prepare(`
        INSERT INTO purchase_order_events (
            purchase_order_id,
            event_type,
            old_status,
            new_status,
            description,
            metadata,
            performed_by
        )
        VALUES (
            ?,
            'created',
            NULL,
            'draft',
            'Purchase order created',
            '{"source":"test"}',
            1
        )
    `).run(order1).lastInsertRowid;

    test('Purchase order event can be created', () => {
        const row = db.prepare(`
            SELECT * FROM purchase_order_events WHERE id = ?
        `).get(eventId);

        if (!row || row.event_type !== 'created') {
            throw new Error('Purchase order event was not saved.');
        }
    });

    test('Invalid event JSON is rejected', () => {
        expectFailure(() => {
            db.prepare(`
                INSERT INTO purchase_order_events (
                    purchase_order_id,
                    event_type,
                    metadata
                )
                VALUES (?, 'test', 'not-json')
            `).run(order1);
        });
    });

    test('Purchase order events cannot be updated', () => {
        expectFailure(() => {
            db.prepare(`
                UPDATE purchase_order_events
                SET description = 'Changed'
                WHERE id = ?
            `).run(eventId);
        });
    });

    test('Purchase order events cannot be deleted', () => {
        expectFailure(() => {
            db.prepare(`
                DELETE FROM purchase_order_events
                WHERE id = ?
            `).run(eventId);
        });
    });

    // --------------------------------------------------------
    // Foreign key and database integrity tests.
    // --------------------------------------------------------

    test('Foreign key check passes', () => {
        const violations = db.pragma('foreign_key_check');

        if (violations.length > 0) {
            throw new Error(JSON.stringify(violations));
        }
    });

    test('SQLite integrity check passes', () => {
        const result = db.pragma('integrity_check');

        if (
            result.length !== 1
            || result[0].integrity_check !== 'ok'
        ) {
            throw new Error(JSON.stringify(result));
        }
    });

    // --------------------------------------------------------
    // Summary.
    // --------------------------------------------------------

    console.log('\n====================');
    console.log('MIGRATION 025 SUMMARY');
    console.log('====================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    if (failed > 0) {
        process.exitCode = 1;
    } else {
        console.log('\nALL TESTS PASSED.');
    }

} catch (error) {
    console.error('\nMIGRATION TEST EXECUTION ERROR:');
    console.error(error);
    process.exitCode = 1;

} finally {
    if (db) {
        db.close();
    }
}
