
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const db = new Database(':memory:');
db.pragma('foreign_keys = ON');

let passed = 0;
let failed = 0;

function test(name, callback) {
    try {
        callback();
        console.log(`PASS: ${name}`);
        passed++;
    } catch (error) {
        console.log(`FAIL: ${name}`);
        console.log(`      ${error.message}`);
        failed++;
    }
}

function expectError(callback) {
    let threw = false;

    try {
        callback();
    } catch {
        threw = true;
    }

    if (!threw) {
        throw new Error(
            'Expected operation to fail, but it succeeded'
        );
    }
}

console.log('\nMIGRATION 024 TESTS');
console.log('====================\n');

try {
    // --------------------------------------------------------
    // 1. MINIMAL EXISTING TABLE STRUCTURES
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
        );

        CREATE TABLE orders (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE order_items (
            id INTEGER PRIMARY KEY,
            order_id INTEGER NOT NULL,
            product_id INTEGER NOT NULL,
            variant_id INTEGER,
            quantity INTEGER NOT NULL,
            UNIQUE (id, order_id),
            FOREIGN KEY (order_id)
                REFERENCES orders(id),
            FOREIGN KEY (product_id)
                REFERENCES products(id),
            FOREIGN KEY (variant_id, product_id)
                REFERENCES product_variants(id, product_id)
        );

        CREATE TABLE order_bundle_components (
            id INTEGER PRIMARY KEY,
            order_item_id INTEGER NOT NULL,
            component_product_id INTEGER NOT NULL,
            component_variant_id INTEGER,
            total_component_quantity INTEGER NOT NULL,
            UNIQUE (id, order_item_id),
            FOREIGN KEY (order_item_id)
                REFERENCES order_items(id)
        );

        CREATE TABLE inventory (
            id INTEGER PRIMARY KEY,
            product_id INTEGER,
            variant_id INTEGER,
            quantity INTEGER NOT NULL DEFAULT 0,
            reserved_quantity INTEGER NOT NULL DEFAULT 0,
            CHECK (
                (product_id IS NOT NULL AND variant_id IS NULL)
                OR
                (product_id IS NULL AND variant_id IS NOT NULL)
            ),
            FOREIGN KEY (product_id)
                REFERENCES products(id),
            FOREIGN KEY (variant_id)
                REFERENCES product_variants(id)
        );

        CREATE TABLE shipments (
            id INTEGER PRIMARY KEY,
            order_id INTEGER NOT NULL,
            UNIQUE (id, order_id),
            FOREIGN KEY (order_id)
                REFERENCES orders(id)
        );

        CREATE TABLE stock_movements (
            id INTEGER PRIMARY KEY
        );

        INSERT INTO users (id)
        VALUES (1), (2);

        INSERT INTO products (id)
        VALUES (1), (2), (3);

        INSERT INTO product_variants (id, product_id)
        VALUES (11, 2), (12, 3);

       INSERT INTO orders (id) VALUES (1), (2), (3), (4), (5);

        INSERT INTO order_items (
            id, order_id, product_id, variant_id, quantity
        )
        VALUES
            (1, 1, 1, NULL, 5),
            (2, 2, 2, NULL, 2),
            (3, 3, 2, 11, 4),
            (4, 4, 3, 12, 3);

        INSERT INTO order_bundle_components (
            id,
            order_item_id,
            component_product_id,
            component_variant_id,
            total_component_quantity
        )
        VALUES
            (1, 2, 1, NULL, 4);

        INSERT INTO inventory (
            id, product_id, variant_id, quantity, reserved_quantity
        )
        VALUES
            (1, 1, NULL, 100, 0),
            (2, NULL, 11, 50, 0),
            (3, NULL, 12, 30, 0);

        INSERT INTO shipments (id, order_id)
        VALUES (1, 1), (2, 2);

        INSERT INTO stock_movements (id)
        VALUES (1), (2), (3);
    `);

    // --------------------------------------------------------
    // 2. APPLY MIGRATION SQL IN MEMORY
    // --------------------------------------------------------

    const migrationPath = path.join(
        __dirname,
        'migrations',
        '024_inventory_reservation_workflow.sql'
    );

    if (!fs.existsSync(migrationPath)) {
        throw new Error(
            'Migration 024 SQL file was not found.'
        );
    }

    const migrationSQL = fs.readFileSync(
        migrationPath,
        'utf8'
    );

    db.exec(migrationSQL);

    test('Migration 024 SQL executes successfully', () => {
        const tables = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name IN (
                  'stock_reservations',
                  'stock_reservation_items',
                  'stock_reservation_events'
              )
        `).all();

        if (tables.length !== 3) {
            throw new Error(
                'Expected all three reservation tables'
            );
        }
    });

    // --------------------------------------------------------
    // 3. TABLE CHECKS
    // --------------------------------------------------------

    const expectedTables = [
        'stock_reservations',
        'stock_reservation_items',
        'stock_reservation_events'
    ];

    for (const table of expectedTables) {
        test(`Table ${table} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                  AND name = ?
            `).get(table);

            if (!result) {
                throw new Error('Table not found');
            }
        });
    }

    // --------------------------------------------------------
    // 4. FIXTURE HELPERS
    // --------------------------------------------------------

    const insertReservation = db.prepare(`
        INSERT INTO stock_reservations (
            order_id,
            status,
            completed_at
        )
        VALUES (?, ?, ?)
    `);

    function createReservation(
        orderId,
        status = 'active'
    ) {
        const completedAt =
            status === 'completed'
                ? '2026-12-19 10:00:00'
                : null;

        return insertReservation.run(
            orderId,
            status,
            completedAt
        ).lastInsertRowid;
    }

    const insertReservationItem = db.prepare(`
        INSERT INTO stock_reservation_items (
            reservation_id,
            order_id,
            inventory_id,
            order_item_id,
            order_bundle_component_id,
            product_id,
            variant_id,
            reserved_quantity
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);

    function createNormalItem(
        reservationId,
        orderId,
        inventoryId,
        orderItemId,
        productId,
        variantId,
        quantity
    ) {
        return insertReservationItem.run(
            reservationId,
            orderId,
            inventoryId,
            orderItemId,
            null,
            productId,
            variantId,
            quantity
        ).lastInsertRowid;
    }

    function createBundleItem(
        reservationId,
        orderId,
        inventoryId,
        orderItemId,
        componentId,
        productId,
        variantId,
        quantity
    ) {
        return insertReservationItem.run(
            reservationId,
            orderId,
            inventoryId,
            orderItemId,
            componentId,
            productId,
            variantId,
            quantity
        ).lastInsertRowid;
    }

    // --------------------------------------------------------
    // 5. RESERVATION CREATION
    // --------------------------------------------------------

    let reservation1;
    let reservation2;
    let reservation3;
    let reservation4;

    test('Normal product reservation can be created', () => {
        reservation1 = createReservation(1);
    });

    test('Bundle order reservation can be created', () => {
        reservation2 = createReservation(2);
    });

    test('Variant order reservation can be created', () => {
        reservation3 = createReservation(3);
    });

    test('Another order reservation can be created', () => {
        reservation4 = createReservation(4);
    });

    test('Duplicate reservation for same order rejected', () => {
        expectError(() => {
            createReservation(1);
        });
    });

    test('Invalid order foreign key rejected', () => {
        expectError(() => {
            createReservation(999);
        });
    });

    test('Invalid reservation status rejected', () => {
        expectError(() => {
            insertReservation.run(
                1,
                'invalid_status',
                null
            );
        });
    });

    test('Completed reservation requires timestamp', () => {
        expectError(() => {
            insertReservation.run(
                1,
                'completed',
                null
            );
        });
    });

    test('Active reservation rejects completion timestamp', () => {
        expectError(() => {
            insertReservation.run(
                1,
                'active',
                '2026-12-19 10:00:00'
            );
        });
    });

    test('Completed reservation with timestamp accepted', () => {
        const result = insertReservation.run(
            5,
            'completed',
            '2026-12-19 10:00:00'
        );

        if (!result.lastInsertRowid) {
            throw new Error('Reservation not created');
        }

        // Remove this test fixture reservation so it does not
        // interfere with the one-reservation-per-order test.
        db.prepare(`
            DELETE FROM stock_reservations
            WHERE id = ?
        `).run(result.lastInsertRowid);
    });

    // --------------------------------------------------------
    // 6. NORMAL PRODUCT RESERVATION ITEMS
    // --------------------------------------------------------

    let normalItemId;

    test('Valid normal product reservation accepted', () => {
        normalItemId = createNormalItem(
            reservation1,
            1,
            1,
            1,
            1,
            null,
            5
        );
    });

    test('Zero reserved quantity rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1, 1, 1, 1, 1, null, 0
            );
        });
    });

    test('Negative reserved quantity rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1, 1, 1, 1, 1, null, -1
            );
        });
    });

    test('Invalid inventory foreign key rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1, 1, 999, 1, 1, null, 2
            );
        });
    });

    test('Invalid order item foreign key rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1, 1, 1, 999, 1, null, 2
            );
        });
    });

    test('Reservation with mismatched order rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1, 2, 1, 1, 1, null, 2
            );
        });
    });

    test('Product mismatch with order item rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1, 1, 1, 1, 2, null, 2
            );
        });
    });

    test('Inventory mismatch with product rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1, 1, 2, 1, 1, null, 2
            );
        });
    });

    // --------------------------------------------------------
    // 7. VARIANT RESERVATIONS
    // --------------------------------------------------------

    test('Valid variant inventory reservation accepted', () => {
        createNormalItem(
            reservation3,
            3,
            2,
            3,
            2,
            11,
            4
        );
    });

    test('Variant from another product rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation3,
                3,
                3,
                3,
                2,
                12,
                4
            );
        });
    });

    test('Variant reservation cannot use product inventory', () => {
        expectError(() => {
            createNormalItem(
                reservation3,
                3,
                1,
                3,
                2,
                11,
                4
            );
        });
    });

    // --------------------------------------------------------
    // 8. BUNDLE COMPONENT RESERVATIONS
    // --------------------------------------------------------

    let bundleItemId;

    test('Valid bundle component reservation accepted', () => {
        bundleItemId = createBundleItem(
            reservation2,
            2,
            1,
            2,
            1,
            1,
            null,
            4
        );
    });

    test('Bundle component quantity can be reserved', () => {
        const item = db.prepare(`
            SELECT reserved_quantity
            FROM stock_reservation_items
            WHERE id = ?
        `).get(bundleItemId);

        if (item.reserved_quantity !== 4) {
            throw new Error('Incorrect reserved quantity');
        }
    });

    test('Bundle component from another order item rejected', () => {
        expectError(() => {
            createBundleItem(
                reservation2,
                2,
                1,
                1,
                1,
                1,
                null,
                2
            );
        });
    });

    test('Bundle component product mismatch rejected', () => {
        expectError(() => {
            createBundleItem(
                reservation2,
                2,
                1,
                2,
                1,
                2,
                null,
                2
            );
        });
    });

    test('Bundle component inventory mismatch rejected', () => {
        expectError(() => {
            createBundleItem(
                reservation2,
                2,
                2,
                2,
                1,
                1,
                null,
                2
            );
        });
    });

    test('Duplicate bundle component reservation rejected', () => {
        expectError(() => {
            createBundleItem(
                reservation2,
                2,
                1,
                2,
                1,
                1,
                null,
                2
            );
        });
    });

    // --------------------------------------------------------
    // 9. RESERVATION ITEM QUANTITY RULES
    // --------------------------------------------------------

    test('Partial dispatch quantity accepted', () => {
        db.prepare(`
            UPDATE stock_reservation_items
            SET dispatched_quantity = 2
            WHERE id = ?
        `).run(normalItemId);
    });

    test('Partial release quantity accepted', () => {
        db.prepare(`
            UPDATE stock_reservation_items
            SET released_quantity = 1
            WHERE id = ?
        `).run(normalItemId);
    });

    test('Dispatched plus released cannot exceed reserved', () => {
        expectError(() => {
            db.prepare(`
                UPDATE stock_reservation_items
                SET dispatched_quantity = 4,
                    released_quantity = 2
                WHERE id = ?
            `).run(normalItemId);
        });
    });

    test('Negative dispatched quantity rejected', () => {
        expectError(() => {
            db.prepare(`
                UPDATE stock_reservation_items
                SET dispatched_quantity = -1
                WHERE id = ?
            `).run(normalItemId);
        });
    });

    test('Negative released quantity rejected', () => {
        expectError(() => {
            db.prepare(`
                UPDATE stock_reservation_items
                SET released_quantity = -1
                WHERE id = ?
            `).run(normalItemId);
        });
    });

    // --------------------------------------------------------
    // 10. DUPLICATE RESERVATION SOURCE PREVENTION
    // --------------------------------------------------------

    test('Duplicate normal order item reservation rejected', () => {
        expectError(() => {
            createNormalItem(
                reservation1,
                1,
                1,
                1,
                1,
                null,
                2
            );
        });
    });

    // --------------------------------------------------------
    // 11. RESERVATION EVENT HELPERS
    // --------------------------------------------------------

    const insertEvent = db.prepare(`
        INSERT INTO stock_reservation_events (
            reservation_id,
            order_id,
            reservation_item_id,
            inventory_id,
            shipment_id,
            stock_movement_id,
            event_type,
            quantity,
            reserved_quantity_before,
            reserved_quantity_after,
            physical_quantity_before,
            physical_quantity_after,
            event_data,
            created_by
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    function createEvent(values = {}) {
        return insertEvent.run(
            values.reservationId,
            values.orderId,
            values.itemId ?? null,
            values.inventoryId ?? null,
            values.shipmentId ?? null,
            values.movementId ?? null,
            values.type,
            values.quantity ?? null,
            values.reservedBefore ?? null,
            values.reservedAfter ?? null,
            values.physicalBefore ?? null,
            values.physicalAfter ?? null,
            values.data ?? null,
            values.createdBy ?? null
        ).lastInsertRowid;
    }

    // --------------------------------------------------------
    // 12. RESERVATION EVENT VALIDATION
    // --------------------------------------------------------

    let createdEventId;

    test('Order-level reservation created event accepted', () => {
        createdEventId = createEvent({
            reservationId: reservation1,
            orderId: 1,
            type: 'reservation_created',
            data: '{"source":"checkout"}'
        });
    });

    test('Order-level reservation completed event accepted', () => {
        createEvent({
            reservationId: reservation4,
            orderId: 4,
            type: 'reservation_completed'
        });
    });

    test('Dispatch event with shipment accepted', () => {
        createEvent({
            reservationId: reservation1,
            orderId: 1,
            itemId: normalItemId,
            inventoryId: 1,
            shipmentId: 1,
            movementId: 1,
            type: 'stock_dispatched',
            quantity: 1,
            reservedBefore: 5,
            reservedAfter: 4,
            physicalBefore: 100,
            physicalAfter: 99,
            createdBy: 1
        });
    });

    test('Partial release event accepted', () => {
        createEvent({
            reservationId: reservation1,
            orderId: 1,
            itemId: normalItemId,
            inventoryId: 1,
            movementId: 2,
            type: 'reservation_partially_released',
            quantity: 1,
            reservedBefore: 4,
            reservedAfter: 3,
            createdBy: 1
        });
    });

    test('Full release event accepted', () => {
        createEvent({
            reservationId: reservation2,
            orderId: 2,
            itemId: bundleItemId,
            inventoryId: 1,
            movementId: 3,
            type: 'reservation_released',
            quantity: 1
        });
    });

    test('Invalid event type rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                type: 'invalid_event'
            });
        });
    });

    test('Zero event quantity rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: normalItemId,
                inventoryId: 1,
                movementId: 1,
                type: 'reservation_released',
                quantity: 0
            });
        });
    });

    test('Negative event quantity rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: normalItemId,
                inventoryId: 1,
                movementId: 1,
                type: 'reservation_released',
                quantity: -1
            });
        });
    });

    test('Dispatch event requires shipment', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: normalItemId,
                inventoryId: 1,
                movementId: 1,
                type: 'stock_dispatched',
                quantity: 1
            });
        });
    });

    test('Dispatch event requires stock movement', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: normalItemId,
                inventoryId: 1,
                shipmentId: 1,
                type: 'stock_dispatched',
                quantity: 1
            });
        });
    });

    test('Release event requires stock movement', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: normalItemId,
                inventoryId: 1,
                type: 'reservation_released',
                quantity: 1
            });
        });
    });

    test('Event rejects invalid JSON', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                type: 'reservation_created',
                data: '{invalid json'
            });
        });
    });

    test('Invalid reservation event foreign key rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: 999,
                orderId: 1,
                type: 'reservation_created'
            });
        });
    });

    test('Event item from another reservation rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: bundleItemId,
                inventoryId: 1,
                type: 'reservation_released',
                quantity: 1,
                movementId: 1
            });
        });
    });

    test('Shipment from another order rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: normalItemId,
                inventoryId: 1,
                shipmentId: 2,
                movementId: 1,
                type: 'stock_dispatched',
                quantity: 1
            });
        });
    });

    test('Invalid stock movement foreign key rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                itemId: normalItemId,
                inventoryId: 1,
                movementId: 999,
                type: 'reservation_released',
                quantity: 1
            });
        });
    });

    test('Invalid actor foreign key rejected', () => {
        expectError(() => {
            createEvent({
                reservationId: reservation1,
                orderId: 1,
                type: 'reservation_created',
                createdBy: 999
            });
        });
    });

    // --------------------------------------------------------
    // 13. IMMUTABLE EVENT HISTORY
    // --------------------------------------------------------

    test('Reservation event update prevented', () => {
        expectError(() => {
            db.prepare(`
                UPDATE stock_reservation_events
                SET event_type = 'reservation_completed'
                WHERE id = ?
            `).run(createdEventId);
        });
    });

    test('Reservation event deletion prevented', () => {
        expectError(() => {
            db.prepare(`
                DELETE FROM stock_reservation_events
                WHERE id = ?
            `).run(createdEventId);
        });
    });

    test('Reservation cannot be deleted while events exist', () => {
        expectError(() => {
            db.prepare(`
                DELETE FROM stock_reservations
                WHERE id = ?
            `).run(reservation1);
        });
    });

    // --------------------------------------------------------
    // 14. INDEX CHECKS
    // --------------------------------------------------------

    const expectedIndexes = [
        'idx_stock_reservations_id_order',
        'idx_stock_reservation_items_id_reservation',
        'idx_stock_reservation_items_unique_source',
        'idx_stock_reservation_items_inventory',
        'idx_stock_reservation_items_order_item',
        'idx_stock_reservation_items_bundle_component',
        'idx_stock_reservation_events_reservation',
        'idx_stock_reservation_events_item',
        'idx_stock_reservation_events_shipment',
        'idx_stock_reservation_events_inventory'
    ];

    for (const index of expectedIndexes) {
        test(`Index ${index} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'index'
                  AND name = ?
            `).get(index);

            if (!result) {
                throw new Error('Index not found');
            }
        });
    }

    // --------------------------------------------------------
    // 15. TRIGGER CHECKS
    // --------------------------------------------------------

    const expectedTriggers = [
        'validate_stock_reservation_inventory_insert',
        'validate_stock_reservation_inventory_update',
        'prevent_stock_reservation_event_update',
        'prevent_stock_reservation_event_delete'
    ];

    for (const trigger of expectedTriggers) {
        test(`Trigger ${trigger} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'trigger'
                  AND name = ?
            `).get(trigger);

            if (!result) {
                throw new Error('Trigger not found');
            }
        });
    }

    // --------------------------------------------------------
    // 16. FOREIGN KEY AND INTEGRITY CHECKS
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
    console.log('\nFATAL MIGRATION TEST ERROR:');
    console.log(error.message);
    failed++;
}

console.log('\n====================');
console.log('MIGRATION 024 SUMMARY');
console.log('====================');
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
console.log(`TOTAL:  ${passed + failed}`);

db.close();

if (failed > 0) {
    process.exit(1);
}
