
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
        throw new Error('Expected operation to fail, but it succeeded');
    }
}

console.log('\nMIGRATION 023 TESTS');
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

        INSERT INTO users (id) VALUES (1), (2);
        INSERT INTO products (id) VALUES (1), (2);

        INSERT INTO product_variants (id, product_id)
        VALUES (1, 1), (2, 2);
    `);

    // --------------------------------------------------------
    // 2. APPLY MIGRATION SQL IN MEMORY
    // --------------------------------------------------------

    const migrationPath = path.join(
        __dirname,
        'migrations',
        '023_product_stock_and_price_alerts.sql'
    );

    const migrationSQL = fs.readFileSync(
        migrationPath,
        'utf8'
    );

    db.exec(migrationSQL);

    test('Migration 023 SQL executes successfully', () => {
        const tables = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name IN (
                  'product_alerts',
                  'product_alert_events'
              )
        `).all();

        if (tables.length !== 2) {
            throw new Error('Expected both migration tables');
        }
    });

    // --------------------------------------------------------
    // 3. TABLE CHECKS
    // --------------------------------------------------------

    for (const table of [
        'product_alerts',
        'product_alert_events'
    ]) {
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

    const insertAlert = db.prepare(`
        INSERT INTO product_alerts (
            user_id,
            product_id,
            variant_id,
            alert_type,
            baseline_price_paisa,
            target_price_paisa
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    function createStockAlert(
        userId = 1,
        productId = 1,
        variantId = null
    ) {
        return insertAlert.run(
            userId,
            productId,
            variantId,
            'back_in_stock',
            null,
            null
        ).lastInsertRowid;
    }

    function createPriceAlert(
        userId = 1,
        productId = 1,
        variantId = null,
        baseline = 10000,
        target = null
    ) {
        return insertAlert.run(
            userId,
            productId,
            variantId,
            'price_drop',
            baseline,
            target
        ).lastInsertRowid;
    }

    // --------------------------------------------------------
    // 5. VALID ALERT CREATION
    // --------------------------------------------------------

    test('Valid product back-in-stock alert accepted', () => {
        createStockAlert();
    });

    test('Valid variant back-in-stock alert accepted', () => {
        createStockAlert(1, 2, 2);
    });

    test('Valid price-drop alert accepted', () => {
        createPriceAlert(2, 1);
    });

    test('Valid price alert with target price accepted', () => {
        createPriceAlert(2, 2, null, 10000, 8000);
    });

    // --------------------------------------------------------
    // 6. INVALID ALERT VALIDATION
    // --------------------------------------------------------

    test('Invalid alert type rejected', () => {
        expectError(() => {
            insertAlert.run(
                1, 1, null, 'invalid_type', null, null
            );
        });
    });

    test('Invalid alert status rejected', () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO product_alerts (
                    user_id, product_id, alert_type, status
                )
                VALUES (1, 1, 'back_in_stock', 'invalid')
            `).run();
        });
    });

    test('Back-in-stock alert rejects baseline price', () => {
        expectError(() => {
            insertAlert.run(
                1, 2, null, 'back_in_stock', 10000, null
            );
        });
    });

    test('Price alert requires baseline price', () => {
        expectError(() => {
            insertAlert.run(
                1, 2, null, 'price_drop', null, null
            );
        });
    });

    test('Zero baseline price rejected', () => {
        expectError(() => {
            createPriceAlert(1, 2, null, 0);
        });
    });

    test('Negative baseline price rejected', () => {
        expectError(() => {
            createPriceAlert(1, 2, null, -100);
        });
    });

    test('Target price equal to baseline rejected', () => {
        expectError(() => {
            createPriceAlert(1, 2, null, 10000, 10000);
        });
    });

    test('Target price above baseline rejected', () => {
        expectError(() => {
            createPriceAlert(1, 2, null, 10000, 12000);
        });
    });

    test('Zero target price rejected', () => {
        expectError(() => {
            createPriceAlert(1, 2, null, 10000, 0);
        });
    });

    test('Negative target price rejected', () => {
        expectError(() => {
            createPriceAlert(1, 2, null, 10000, -100);
        });
    });

    test('Invalid user foreign key rejected', () => {
        expectError(() => {
            createStockAlert(999, 1);
        });
    });

    test('Invalid product foreign key rejected', () => {
        expectError(() => {
            createStockAlert(1, 999);
        });
    });

    test('Variant belonging to another product rejected', () => {
        expectError(() => {
            createStockAlert(1, 1, 2);
        });
    });

    test('Valid product without variant accepted', () => {
        createStockAlert(2, 2, null);
    });

    // --------------------------------------------------------
    // 7. STATUS VALIDATION
    // --------------------------------------------------------

    test('Triggered alert requires triggered_at', () => {
        expectError(() => {
            db.prepare(`
                UPDATE product_alerts
                SET status = 'triggered'
                WHERE id = 1
            `).run();
        });
    });

    test('Triggered alert with timestamp accepted', () => {
        db.prepare(`
            UPDATE product_alerts
            SET status = 'triggered',
                triggered_at = CURRENT_TIMESTAMP
            WHERE id = 1
        `).run();
    });

    test('Non-triggered alert rejects triggered_at', () => {
        expectError(() => {
            db.prepare(`
                UPDATE product_alerts
                SET status = 'cancelled',
                    triggered_at = CURRENT_TIMESTAMP
                WHERE id = 2
            `).run();
        });
    });

    test('Alert can be cancelled without trigger timestamp', () => {
        db.prepare(`
            UPDATE product_alerts
            SET status = 'cancelled'
            WHERE id = 2
        `).run();
    });

    test('Alert can be expired without trigger timestamp', () => {
        const id = createStockAlert(1, 2, null);

        db.prepare(`
            UPDATE product_alerts
            SET status = 'expired'
            WHERE id = ?
        `).run(id);
    });

    // --------------------------------------------------------
    // 8. EXPIRATION VALIDATION
    // --------------------------------------------------------

    test('Expiration after creation accepted', () => {
        db.prepare(`
            INSERT INTO product_alerts (
                user_id,
                product_id,
                alert_type,
                expires_at
            )
            VALUES (
                1,
                1,
                'back_in_stock',
                datetime('now', '+1 day')
            )
        `).run();
    });

    test('Expiration before creation rejected', () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO product_alerts (
                    user_id,
                    product_id,
                    alert_type,
                    expires_at
                )
                VALUES (
                    1,
                    2,
                    'back_in_stock',
                    datetime('now', '-1 day')
                )
            `).run();
        });
    });

    // --------------------------------------------------------
    // 9. DUPLICATE ACTIVE ALERT PREVENTION
    // --------------------------------------------------------

    test('Duplicate active product alert rejected', () => {
        expectError(() => {
            createStockAlert(1, 1);
        });
    });

    test('Different customer can create same alert', () => {
        createStockAlert(2, 1);
    });

    test('Different alert type can be created for same product', () => {
        createPriceAlert(1, 1);
    });

    test('Different variant alert is allowed', () => {
        createStockAlert(1, 2, 2);
    });

    test('New alert allowed after previous alert cancelled', () => {
        db.prepare(`
            UPDATE product_alerts
            SET status = 'cancelled'
            WHERE user_id = 2
              AND product_id = 1
              AND variant_id IS NULL
              AND alert_type = 'back_in_stock'
              AND status = 'active'
        `).run();

        createStockAlert(2, 1);
    });

    // --------------------------------------------------------
    // 10. ALERT EVENT TESTS
    // --------------------------------------------------------

    // Customer 2, product 1, variant 1 is a separate
    // combination from the previously created alerts.
    const alertId = createStockAlert(2, 1, 1);

    const insertEvent = db.prepare(`
        INSERT INTO product_alert_events (
            alert_id,
            event_type,
            event_data
        )
        VALUES (?, ?, ?)
    `);

    test('Created event accepted', () => {
        insertEvent.run(alertId, 'created', '{"source":"test"}');
    });

    test('Triggered event accepted', () => {
        insertEvent.run(alertId, 'triggered', null);
    });

    test('Cancelled event accepted', () => {
        insertEvent.run(alertId, 'cancelled', null);
    });

    test('Expired event accepted', () => {
        insertEvent.run(alertId, 'expired', null);
    });

    test('Invalid event type rejected', () => {
        expectError(() => {
            insertEvent.run(alertId, 'invalid_event', null);
        });
    });

    test('Invalid event JSON rejected', () => {
        expectError(() => {
            insertEvent.run(alertId, 'created', '{invalid json');
        });
    });

    test('Invalid alert event foreign key rejected', () => {
        expectError(() => {
            insertEvent.run(999, 'created', null);
        });
    });

    test('Alert event update prevented', () => {
        const event = db.prepare(`
            SELECT id
            FROM product_alert_events
            LIMIT 1
        `).get();

        expectError(() => {
            db.prepare(`
                UPDATE product_alert_events
                SET event_type = 'cancelled'
                WHERE id = ?
            `).run(event.id);
        });
    });

    test('Alert event deletion prevented', () => {
        const event = db.prepare(`
            SELECT id
            FROM product_alert_events
            LIMIT 1
        `).get();

        expectError(() => {
            db.prepare(`
                DELETE FROM product_alert_events
                WHERE id = ?
            `).run(event.id);
        });
    });

    test('Alert cannot be deleted while event history exists', () => {
        expectError(() => {
            db.prepare(`
                DELETE FROM product_alerts
                WHERE id = ?
            `).run(alertId);
        });
    });

    // --------------------------------------------------------
    // 11. INDEX AND TRIGGER CHECKS
    // --------------------------------------------------------

    const expectedIndexes = [
        'idx_product_alerts_user_created',
        'idx_product_alerts_product',
        'idx_product_alerts_variant',
        'idx_product_alerts_active_stock',
        'idx_product_alerts_active_price',
        'idx_product_alerts_unique_active',
        'idx_product_alert_events_alert'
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

    const expectedTriggers = [
        'prevent_product_alert_event_update',
        'prevent_product_alert_event_delete'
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
    // 12. FOREIGN KEY AND INTEGRITY CHECKS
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
console.log('MIGRATION 023 SUMMARY');
console.log('====================');
console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
console.log(`TOTAL:  ${passed + failed}`);

db.close();

if (failed > 0) {
    process.exit(1);
}
