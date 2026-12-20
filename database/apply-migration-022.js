
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');

const migrationPath = path.join(
    __dirname,
    'migrations',
    '022_product_bundles_and_kits.sql'
);

const backupPath = path.join(
    __dirname,
    'mehranautos.before-migration-022.db'
);

const migrationVersion =
    '022_product_bundles_and_kits';

const newTables = [
    'product_bundles',
    'product_bundle_components',
    'product_bundle_selection_groups',
    'product_bundle_selection_options',
    'shopping_cart_bundle_components',
    'order_bundle_components',
    'product_bundle_reviews',
    'product_bundle_review_helpful_votes',
    'product_bundle_review_events',
    'return_bundle_components'
];

async function applyMigration() {
    let db;

    try {
        if (!fs.existsSync(databasePath)) {
            throw new Error('Database file was not found.');
        }

        if (!fs.existsSync(migrationPath)) {
            throw new Error('Migration SQL file was not found.');
        }

        db = new Database(databasePath);
        db.pragma('foreign_keys = ON');

        // Check migration history.
        const migrationExists = db.prepare(`
            SELECT version
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        if (migrationExists) {
            console.log('Migration 022 is already applied.');
            return;
        }

        // Check that none of the new tables already exist.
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
        }

        // Verify the cart column has not already been added.
        const cartColumns = db.pragma(
            'table_info(shopping_cart_items)'
        );

        if (
            cartColumns.some(
                column =>
                    column.name === 'bundle_configuration_hash'
            )
        ) {
            throw new Error(
                'bundle_configuration_hash already exists in shopping_cart_items. Inspect the database before proceeding.'
            );
        }

        // Never overwrite an existing backup.
        if (fs.existsSync(backupPath)) {
            throw new Error(
                'Migration backup already exists. Rename or inspect it before proceeding.'
            );
        }

        // Create backup before applying migration.
        console.log('Creating database backup...');

        await db.backup(backupPath);

        console.log('\nBACKUP CREATED:');
        console.log(backupPath);

        // Read SQL migration.
        const migrationSQL = fs.readFileSync(
            migrationPath,
            'utf8'
        );

        console.log('\nApplying Migration 022...');

        // Apply SQL and migration history in one transaction.
        const apply = db.transaction(() => {
            db.exec(migrationSQL);

            db.prepare(`
                INSERT INTO schema_migrations (version)
                VALUES (?)
            `).run(migrationVersion);
        });

        apply();

        // Verify migration record.
        const migrationRecord = db.prepare(`
            SELECT version, applied_at
            FROM schema_migrations
            WHERE version = ?
        `).get(migrationVersion);

        // Verify table count.
        const tables = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        `).all();

        // Verify the new cart column.
        const updatedCartColumns = db.pragma(
            'table_info(shopping_cart_items)'
        );

        const cartColumnExists = updatedCartColumns.some(
            column =>
                column.name === 'bundle_configuration_hash'
        );

        // Verify foreign keys.
        const foreignKeyErrors = db.pragma(
            'foreign_key_check'
        );

        // Verify database integrity.
        const integrity = db.pragma(
            'integrity_check'
        );

        console.log('\nMIGRATION 022: SUCCESS');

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

        console.log('\nCART COLUMN:');

        console.log(
            cartColumnExists
                ? 'PASS: bundle_configuration_hash exists'
                : 'FAIL: bundle_configuration_hash is missing'
        );

        if (!cartColumnExists) {
            throw new Error(
                'Bundle configuration column verification failed.'
            );
        }

        console.log('\nFOREIGN KEY CHECK:');

        console.log(
            foreignKeyErrors.length === 0
                ? 'PASS: No foreign key errors'
                : foreignKeyErrors
        );

        console.log('\nDATABASE INTEGRITY:');

        console.log(
            integrity.length === 1 &&
            integrity[0].integrity_check === 'ok'
                ? 'PASS: Database integrity is OK'
                : integrity
        );

        if (foreignKeyErrors.length > 0) {
            throw new Error('Foreign key check failed.');
        }

        if (
            integrity.length !== 1 ||
            integrity[0].integrity_check !== 'ok'
        ) {
            throw new Error('Database integrity check failed.');
        }

    } catch (error) {
        console.error('\nMIGRATION 022 FAILED:');
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        if (db) {
            db.close();
        }
    }
}

applyMigration();
