
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');

const migrationPath = path.join(
    __dirname,
    'migrations',
    '024_inventory_reservation_workflow.sql'
);

const backupPath = path.join(
    __dirname,
    'mehranautos.before-migration-024.db'
);

const migrationVersion =
    '024_inventory_reservation_workflow';

const previousMigrationVersion =
    '023_product_stock_and_price_alerts';

const newTables = [
    'stock_reservations',
    'stock_reservation_items',
    'stock_reservation_events'
];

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

const expectedTriggers = [
    'validate_stock_reservation_inventory_insert',
    'validate_stock_reservation_inventory_update',
    'prevent_stock_reservation_event_update',
    'prevent_stock_reservation_event_delete'
];

const requiredParentTables = [
    'orders',
    'order_items',
    'order_bundle_components',
    'inventory',
    'products',
    'product_variants',
    'shipments',
    'stock_movements',
    'users'
];

async function applyMigration() {
    let db;

    try {
        // ----------------------------------------------------
        // 1. CHECK REQUIRED FILES
        // ----------------------------------------------------

        console.log('CHECKING REQUIRED FILES:');

        if (!fs.existsSync(databasePath)) {
            throw new Error('Database file was not found.');
        }

        console.log('PASS: Database file exists');

        if (!fs.existsSync(migrationPath)) {
            throw new Error('Migration SQL file was not found.');
        }

        console.log('PASS: Migration SQL file exists');

        db = new Database(databasePath);
        db.pragma('foreign_keys = ON');

        // ----------------------------------------------------
        // 2. CHECK MIGRATION HISTORY
        // ----------------------------------------------------

        console.log('\nCHECKING MIGRATION HISTORY:');

        const migrationTable = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name = 'schema_migrations'
        `).get();

        if (!migrationTable) {
            throw new Error(
                'schema_migrations table was not found.'
            );
        }

        const previousMigration = db.prepare(`
            SELECT version
            FROM schema_migrations
            WHERE version = ?
        `).get(previousMigrationVersion);

        if (!previousMigration) {
            throw new Error(
                'Migration 023 is not recorded. Migration 024 cannot proceed.'
            );
        }

        console.log('PASS: Migration 023 is recorded');

        const migrationExists = db.prepare(`
            SELECT version
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        if (migrationExists) {
            console.log('Migration 024 is already applied.');
            return;
        }

        console.log('PASS: Migration 024 is not yet applied');

        // ----------------------------------------------------
        // 3. CHECK REQUIRED PARENT TABLES
        // ----------------------------------------------------

        console.log('\nCHECKING REQUIRED PARENT TABLES:');

        for (const table of requiredParentTables) {
            const exists = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                  AND name = ?
            `).get(table);

            if (!exists) {
                throw new Error(
                    `Required parent table ${table} was not found.`
                );
            }

            console.log(`PASS: ${table}`);
        }

        // ----------------------------------------------------
        // 4. CHECK NEW TABLES DO NOT ALREADY EXIST
        // ----------------------------------------------------

        console.log('\nCHECKING NEW TABLES:');

        for (const table of newTables) {
            const exists = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                  AND name = ?
            `).get(table);

            if (exists) {
                throw new Error(
                    `Table ${table} already exists. Inspect the database before proceeding.`
                );
            }

            console.log(`PASS: ${table} does not exist`);
        }

        // ----------------------------------------------------
        // 5. CHECK BACKUP DOES NOT ALREADY EXIST
        // ----------------------------------------------------

        if (fs.existsSync(backupPath)) {
            throw new Error(
                'Migration 024 backup already exists. Rename or inspect it before proceeding.'
            );
        }

        // ----------------------------------------------------
        // 6. CREATE DATABASE BACKUP
        // ----------------------------------------------------

        console.log('\nCREATING DATABASE BACKUP...');

        await db.backup(backupPath);

        if (!fs.existsSync(backupPath)) {
            throw new Error(
                'Database backup could not be verified.'
            );
        }

        const backupStats = fs.statSync(backupPath);

        if (backupStats.size === 0) {
            throw new Error(
                'Database backup is empty.'
            );
        }

        console.log('\nBACKUP CREATED:');
        console.log(backupPath);

        console.log(
            'BACKUP SIZE:',
            backupStats.size,
            'bytes'
        );

        // ----------------------------------------------------
        // 7. READ MIGRATION SQL
        // ----------------------------------------------------

        const migrationSQL = fs.readFileSync(
            migrationPath,
            'utf8'
        );

        // ----------------------------------------------------
        // 8. APPLY MIGRATION AND RECORD HISTORY
        // ----------------------------------------------------

        console.log('\nAPPLYING MIGRATION 024...');

        const apply = db.transaction(() => {
            db.exec(migrationSQL);

            db.prepare(`
                INSERT INTO schema_migrations (version)
                VALUES (?)
            `).run(migrationVersion);
        });

        apply();

        // ----------------------------------------------------
        // 9. VERIFY MIGRATION RECORD
        // ----------------------------------------------------

        console.log('\nVERIFYING MIGRATION RECORD:');

        const migrationRecord = db.prepare(`
            SELECT version, applied_at
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        if (!migrationRecord) {
            throw new Error(
                'Migration 024 history record was not found.'
            );
        }

        console.log('PASS: Migration 024 recorded');

        console.log('\nMIGRATION RECORD:');
        console.table([migrationRecord]);

        // ----------------------------------------------------
        // 10. VERIFY NEW TABLES
        // ----------------------------------------------------

        console.log('\nTABLE VERIFICATION:');

        const tables = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        `).all();

        for (const table of newTables) {
            const exists = tables.some(
                item => item.name === table
            );

            console.log(
                exists ? 'PASS:' : 'FAIL:',
                table
            );

            if (!exists) {
                throw new Error(
                    `Expected table ${table} was not found.`
                );
            }
        }

        console.log('\nTOTAL TABLES:', tables.length);

        // ----------------------------------------------------
        // 11. VERIFY INDEXES
        // ----------------------------------------------------

        console.log('\nINDEX VERIFICATION:');

        for (const index of expectedIndexes) {
            const exists = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'index'
                  AND name = ?
            `).get(index);

            console.log(
                exists ? 'PASS:' : 'FAIL:',
                index
            );

            if (!exists) {
                throw new Error(
                    `Expected index ${index} was not found.`
                );
            }
        }

        // ----------------------------------------------------
        // 12. VERIFY TRIGGERS
        // ----------------------------------------------------

        console.log('\nTRIGGER VERIFICATION:');

        for (const trigger of expectedTriggers) {
            const exists = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'trigger'
                  AND name = ?
            `).get(trigger);

            console.log(
                exists ? 'PASS:' : 'FAIL:',
                trigger
            );

            if (!exists) {
                throw new Error(
                    `Expected trigger ${trigger} was not found.`
                );
            }
        }

        // ----------------------------------------------------
        // 13. VERIFY FOREIGN KEYS
        // ----------------------------------------------------

        console.log('\nFOREIGN KEY CHECK:');

        const foreignKeyErrors = db.pragma(
            'foreign_key_check'
        );

        console.log(
            foreignKeyErrors.length === 0
                ? 'PASS: No foreign key errors'
                : foreignKeyErrors
        );

        if (foreignKeyErrors.length > 0) {
            throw new Error(
                'Foreign key check failed.'
            );
        }

        // ----------------------------------------------------
        // 14. VERIFY DATABASE INTEGRITY
        // ----------------------------------------------------

        console.log('\nDATABASE INTEGRITY:');

        const integrity = db.pragma(
            'integrity_check'
        );

        const integrityPassed =
            integrity.length === 1 &&
            integrity[0].integrity_check === 'ok';

        console.log(
            integrityPassed
                ? 'PASS: Database integrity is OK'
                : integrity
        );

        if (!integrityPassed) {
            throw new Error(
                'Database integrity check failed.'
            );
        }

        // ----------------------------------------------------
        // 15. FINAL RESULT
        // ----------------------------------------------------

        console.log('\n================================');
        console.log('MIGRATION 024 COMPLETED SUCCESSFULLY');
        console.log('================================');

    } catch (error) {
        console.error('\nMIGRATION 024 FAILED:');
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        if (db) {
            db.close();
        }
    }
}

applyMigration();
