
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');

const migrationPath = path.join(
    __dirname,
    'migrations',
    '023_product_stock_and_price_alerts.sql'
);

const backupPath = path.join(
    __dirname,
    'mehranautos.before-migration-023.db'
);

const migrationVersion =
    '023_product_stock_and_price_alerts';

const newTables = [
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

const requiredParentTables = [
    'users',
    'products',
    'product_variants'
];

async function applyMigration() {
    let db;

    try {
        // ----------------------------------------------------
        // 1. CHECK REQUIRED FILES
        // ----------------------------------------------------

        if (!fs.existsSync(databasePath)) {
            throw new Error('Database file was not found.');
        }

        if (!fs.existsSync(migrationPath)) {
            throw new Error('Migration SQL file was not found.');
        }

        db = new Database(databasePath);
        db.pragma('foreign_keys = ON');

        // ----------------------------------------------------
        // 2. CHECK MIGRATION HISTORY
        // ----------------------------------------------------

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

        const migrationExists = db.prepare(`
            SELECT version
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        if (migrationExists) {
            console.log('Migration 023 is already applied.');
            return;
        }

        // ----------------------------------------------------
        // 3. CHECK REQUIRED PARENT TABLES
        // ----------------------------------------------------

        console.log('CHECKING REQUIRED TABLES:');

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
                'Migration 023 backup already exists. Rename or inspect it before proceeding.'
            );
        }

        // ----------------------------------------------------
        // 6. CREATE DATABASE BACKUP
        // ----------------------------------------------------

        console.log('\nCreating database backup...');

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

        console.log('\nApplying Migration 023...');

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

        const migrationRecord = db.prepare(`
            SELECT version, applied_at
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        if (!migrationRecord) {
            throw new Error(
                'Migration history record was not found.'
            );
        }

        // ----------------------------------------------------
        // 10. VERIFY TABLES
        // ----------------------------------------------------

        const tables = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        `).all();

        console.log('\nMIGRATION 023: SUCCESS');

        console.log('\nMIGRATION RECORD:');
        console.log(migrationRecord);

        console.log('\nTOTAL TABLES:', tables.length);

        console.log('\nNEW TABLES:');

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

        console.log('\n================================');
        console.log('MIGRATION 023 COMPLETED SUCCESSFULLY');
        console.log('================================');

    } catch (error) {
        console.error('\nMIGRATION 023 FAILED:');
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        if (db) {
            db.close();
        }
    }
}

applyMigration();
