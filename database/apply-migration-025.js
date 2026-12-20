
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');

const migrationPath = path.join(
    __dirname,
    'migrations',
    '025_supplier_management_and_purchase_orders.sql'
);

const backupPath = path.join(
    __dirname,
    'mehranautos.before-migration-025.db'
);

const migrationVersion =
    '025_supplier_management_and_purchase_orders';

const previousMigrationVersion =
    '024_inventory_reservation_workflow';

const newTables = [
    'suppliers',
    'supplier_products',
    'purchase_orders',
    'purchase_order_items',
    'goods_receipts',
    'goods_receipt_items',
    'purchase_order_events'
];

const requiredParentTables = [
    'users',
    'products',
    'product_variants',
    'inventory',
    'stock_movements'
];

// Extract index and trigger names from the migration SQL.
// This includes indexes/triggers declared later in the file,
// including triggers that are dropped and recreated.
function extractSchemaObjectNames(sql, objectType) {
    const pattern = objectType === 'index'
        ? /\bCREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?([A-Za-z_][A-Za-z0-9_]*)["`]?/gi
        : /\bCREATE\s+TRIGGER\s+(?:IF\s+NOT\s+EXISTS\s+)?["`]?([A-Za-z_][A-Za-z0-9_]*)["`]?/gi;

    const names = new Set();

    for (const match of sql.matchAll(pattern)) {
        names.add(match[1]);
    }

    return [...names];
}

function tableExists(db, tableName) {
    return !!db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name = ?
    `).get(tableName);
}

function schemaObjectExists(db, objectType, objectName) {
    return !!db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = ?
          AND name = ?
    `).get(objectType, objectName);
}

async function applyMigration() {
    let db;

    try {
        // ----------------------------------------------------
        // 1. CHECK REQUIRED FILES
        // ----------------------------------------------------

        console.log('============================================');
        console.log('MIGRATION 025 - SUPPLIER MANAGEMENT');
        console.log('============================================');

        console.log('\nCHECKING REQUIRED FILES:');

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
        // 2. READ MIGRATION SQL
        // ----------------------------------------------------

        const migrationSQL = fs.readFileSync(
            migrationPath,
            'utf8'
        );

        const expectedIndexes = extractSchemaObjectNames(
            migrationSQL,
            'index'
        );

        const expectedTriggers = extractSchemaObjectNames(
            migrationSQL,
            'trigger'
        );

        if (expectedIndexes.length === 0) {
            throw new Error(
                'No CREATE INDEX statements were found in the migration SQL.'
            );
        }

        if (expectedTriggers.length === 0) {
            throw new Error(
                'No CREATE TRIGGER statements were found in the migration SQL.'
            );
        }

        console.log('\nMIGRATION SQL OBJECTS:');
        console.log('Expected tables:', newTables.length);
        console.log('Indexes found:', expectedIndexes.length);
        console.log('Triggers found:', expectedTriggers.length);

        // ----------------------------------------------------
        // 3. CHECK MIGRATION HISTORY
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
                'Migration 024 is not recorded. Migration 025 cannot proceed.'
            );
        }

        console.log('PASS: Migration 024 is recorded');

        const migrationExists = db.prepare(`
            SELECT version
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        if (migrationExists) {
            console.log('Migration 025 is already applied.');
            return;
        }

        console.log('PASS: Migration 025 is not yet applied');

        const latestMigration = db.prepare(`
            SELECT version
            FROM schema_migrations
            ORDER BY version DESC
            LIMIT 1
        `).get();

        if (
            !latestMigration ||
            latestMigration.version !== previousMigrationVersion
        ) {
            throw new Error(
                `Migration 024 must be the latest migration. Latest recorded migration: ${latestMigration?.version || 'none'}`
            );
        }

        console.log('PASS: Migration 024 is the latest migration');

        // ----------------------------------------------------
        // 4. CHECK REQUIRED PARENT TABLES
        // ----------------------------------------------------

        console.log('\nCHECKING REQUIRED PARENT TABLES:');

        for (const table of requiredParentTables) {
            if (!tableExists(db, table)) {
                throw new Error(
                    `Required parent table ${table} was not found.`
                );
            }

            console.log(`PASS: ${table}`);
        }

        // ----------------------------------------------------
        // 5. CHECK NEW TABLES DO NOT ALREADY EXIST
        // ----------------------------------------------------

        console.log('\nCHECKING NEW TABLES:');

        for (const table of newTables) {
            if (tableExists(db, table)) {
                throw new Error(
                    `Table ${table} already exists. Inspect the database before proceeding.`
                );
            }

            console.log(`PASS: ${table} does not exist`);
        }

        // ----------------------------------------------------
        // 6. CHECK BACKUP DOES NOT ALREADY EXIST
        // ----------------------------------------------------

        console.log('\nCHECKING BACKUP LOCATION:');

        if (fs.existsSync(backupPath)) {
            throw new Error(
                'Migration 025 backup already exists. Inspect or rename it before proceeding.'
            );
        }

        console.log('PASS: Backup file does not already exist');

        // ----------------------------------------------------
        // 7. RECORD CURRENT TABLE COUNT
        // ----------------------------------------------------

        const tablesBefore = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
        `).all();

        const tableCountBefore = tablesBefore.length;

        console.log(
            '\nTABLE COUNT BEFORE MIGRATION:',
            tableCountBefore
        );

        // ----------------------------------------------------
        // 8. CREATE DATABASE BACKUP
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
        // 9. APPLY MIGRATION AND RECORD HISTORY
        // ----------------------------------------------------

        console.log('\nAPPLYING MIGRATION 025...');

        const apply = db.transaction(() => {
            db.exec(migrationSQL);

            db.prepare(`
                INSERT INTO schema_migrations (version)
                VALUES (?)
            `).run(migrationVersion);
        });

        apply();

        console.log('PASS: Migration SQL executed');
        console.log('PASS: Migration history recorded');

        // ----------------------------------------------------
        // 10. VERIFY MIGRATION RECORD
        // ----------------------------------------------------

        console.log('\nVERIFYING MIGRATION RECORD:');

        const migrationRecord = db.prepare(`
            SELECT version, applied_at
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        if (!migrationRecord) {
            throw new Error(
                'Migration 025 history record was not found.'
            );
        }

        console.log('PASS: Migration 025 recorded');

        console.log('\nMIGRATION RECORD:');
        console.table([migrationRecord]);

        // ----------------------------------------------------
        // 11. VERIFY NEW TABLES
        // ----------------------------------------------------

        console.log('\nTABLE VERIFICATION:');

        for (const table of newTables) {
            const exists = tableExists(db, table);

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

        const tablesAfter = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        `).all();

        console.log('\nTOTAL TABLES BEFORE:', tableCountBefore);
        console.log('TOTAL TABLES AFTER:', tablesAfter.length);
        console.log(
            'EXPECTED TABLE COUNT:',
            tableCountBefore + newTables.length
        );

        if (
            tablesAfter.length !==
            tableCountBefore + newTables.length
        ) {
            throw new Error(
                'Unexpected database table count after migration.'
            );
        }

        console.log('PASS: Table count increased by exactly 7');

        // ----------------------------------------------------
        // 12. VERIFY INDEXES
        // ----------------------------------------------------

        console.log('\nINDEX VERIFICATION:');

        for (const index of expectedIndexes) {
            const exists = schemaObjectExists(
                db,
                'index',
                index
            );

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

        console.log(
            'PASS: All',
            expectedIndexes.length,
            'expected indexes exist'
        );

        // ----------------------------------------------------
        // 13. VERIFY TRIGGERS
        // ----------------------------------------------------

        console.log('\nTRIGGER VERIFICATION:');

        for (const trigger of expectedTriggers) {
            const exists = schemaObjectExists(
                db,
                'trigger',
                trigger
            );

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

        console.log(
            'PASS: All',
            expectedTriggers.length,
            'expected triggers exist'
        );

        // ----------------------------------------------------
        // 14. VERIFY FOREIGN KEYS
        // ----------------------------------------------------

        console.log('\nFOREIGN KEY CHECK:');

        const foreignKeyErrors = db.pragma(
            'foreign_key_check'
        );

        if (foreignKeyErrors.length > 0) {
            console.table(foreignKeyErrors);

            throw new Error(
                'Foreign key check failed.'
            );
        }

        console.log('PASS: No foreign key errors');

        // ----------------------------------------------------
        // 15. VERIFY DATABASE INTEGRITY
        // ----------------------------------------------------

        console.log('\nDATABASE INTEGRITY:');

        const integrity = db.pragma(
            'integrity_check'
        );

        const integrityPassed =
            integrity.length === 1 &&
            integrity[0].integrity_check === 'ok';

        if (!integrityPassed) {
            console.table(integrity);

            throw new Error(
                'Database integrity check failed.'
            );
        }

        console.log('PASS: Database integrity is OK');

        // ----------------------------------------------------
        // 16. FINAL RESULT
        // ----------------------------------------------------

        console.log('\n============================================');
        console.log('MIGRATION 025 COMPLETED SUCCESSFULLY');
        console.log('============================================');

        console.log('New tables:', newTables.length);
        console.log('Indexes verified:', expectedIndexes.length);
        console.log('Triggers verified:', expectedTriggers.length);
        console.log('Total database tables:', tablesAfter.length);
        console.log('Foreign key errors:', 0);
        console.log('Database integrity: OK');

    } catch (error) {
        console.error('\nMIGRATION 025 FAILED:');
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        if (db) {
            db.close();
        }
    }
}

applyMigration();
