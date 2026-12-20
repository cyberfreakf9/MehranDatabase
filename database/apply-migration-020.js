
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');

const migrationPath = path.join(
    __dirname,
    'migrations',
    '020_cms_and_website_content_management.sql'
);

const backupPath = path.join(
    __dirname,
    'mehranautos.before-migration-020.db'
);

const migrationVersion = '020_cms_and_website_content_management';

const newTables = [
    'cms_pages',
    'cms_page_revisions',
    'cms_faqs',
    'cms_banners'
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
            console.log('Migration 020 is already applied.');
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

        console.log('\nApplying Migration 020...');

        // Apply SQL and migration history in one transaction.
        const apply = db.transaction(() => {
            db.exec(migrationSQL);

            db.prepare(`
                INSERT INTO schema_migrations (version)
                VALUES (?)
            `).run(migrationVersion);
        });

        apply();

        // Verify table count.
        const tables = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
            AND name NOT LIKE 'sqlite_%'
            ORDER BY name
        `).all();

        // Verify foreign keys.
        const foreignKeyErrors = db.pragma(
            'foreign_key_check'
        );

        // Verify database integrity.
        const integrity = db.pragma(
            'integrity_check'
        );

        console.log('\nMIGRATION 020: SUCCESS');

        console.log('\nTOTAL TABLES:', tables.length);

        console.log('\nNEW TABLES:');

        for (const table of newTables) {
            console.log('PASS:', table);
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
            throw new Error(
                'Foreign key check failed.'
            );
        }

        if (
            integrity.length !== 1 ||
            integrity[0].integrity_check !== 'ok'
        ) {
            throw new Error(
                'Database integrity check failed.'
            );
        }

    } catch (error) {
        console.error('\nMIGRATION 020 FAILED:');
        console.error(error.message);

        process.exitCode = 1;

    } finally {
        if (db) {
            db.close();
        }
    }
}

applyMigration();
