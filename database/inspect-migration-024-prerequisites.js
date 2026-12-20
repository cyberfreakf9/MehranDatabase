
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'mehranautos.db');
const db = new Database(dbPath, { readonly: true });

const tablesToInspect = [
    'inventory',
    'stock_movements',
    'products',
    'product_variants',
    'orders',
    'order_items',
    'shopping_carts',
    'shopping_cart_items',
    'shipments',
    'shipment_items',
    'return_items',
    'product_alerts',
    'product_alert_events',
    'product_bundle_components',
    'product_bundle_selection_options',
    'shopping_cart_bundle_components'
];

function heading(text) {
    console.log('\n' + '='.repeat(65));
    console.log(text);
    console.log('='.repeat(65));
}

try {
    heading('MIGRATION 024 - INVENTORY WORKFLOW INSPECTION');

    console.log('\nDATABASE:');
    console.log(dbPath);

    console.log('\nSQLITE VERSION:');
    console.log(db.prepare('SELECT sqlite_version() AS version').get());

    // Migration history
    heading('MIGRATION HISTORY');

    const migrations = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        ORDER BY version DESC
        LIMIT 8
    `).all();

    console.table(migrations);

    // Inspect relevant tables
    for (const table of tablesToInspect) {
        heading(`TABLE: ${table}`);

        const exists = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table' AND name = ?
        `).get(table);

        if (!exists) {
            console.log('TABLE DOES NOT EXIST');
            continue;
        }

        console.log('\nCOLUMNS:');
        console.table(db.prepare(
            `PRAGMA table_info("${table}")`
        ).all());

        console.log('\nFOREIGN KEYS:');
        console.table(db.prepare(
            `PRAGMA foreign_key_list("${table}")`
        ).all());

        console.log('\nINDEXES:');
        const indexes = db.prepare(
            `PRAGMA index_list("${table}")`
        ).all();

        console.table(indexes);

        for (const index of indexes) {
            const details = db.prepare(
                `PRAGMA index_info("${index.name}")`
            ).all();

            console.log(`INDEX DETAILS: ${index.name}`);
            console.table(details);
        }

        console.log('\nTRIGGERS:');
        const triggers = db.prepare(`
            SELECT name, sql
            FROM sqlite_master
            WHERE type = 'trigger' AND tbl_name = ?
            ORDER BY name
        `).all(table);

        if (triggers.length === 0) {
            console.log('No triggers found.');
        } else {
            for (const trigger of triggers) {
                console.log(`\n${trigger.name}:`);
                console.log(trigger.sql);
            }
        }
    }

    // Search for inventory and reservation-related objects
    heading('ALL INVENTORY / RESERVATION RELATED OBJECTS');

    const relatedObjects = db.prepare(`
        SELECT type, name, tbl_name, sql
        FROM sqlite_master
        WHERE
            lower(name) LIKE '%stock%'
            OR lower(name) LIKE '%invent%'
            OR lower(name) LIKE '%reserv%'
            OR lower(name) LIKE '%movement%'
            OR lower(name) LIKE '%shipment%'
        ORDER BY type, name
    `).all();

    for (const object of relatedObjects) {
        console.log(`\n${object.type.toUpperCase()}: ${object.name}`);
        console.log(`TABLE: ${object.tbl_name}`);

        if (object.sql) {
            console.log(object.sql);
        }
    }

    // Integrity checks
    heading('DATABASE INTEGRITY');

    const foreignKeyErrors = db.pragma('foreign_key_check');
    console.log('FOREIGN KEY ERRORS:', foreignKeyErrors.length);

    if (foreignKeyErrors.length > 0) {
        console.table(foreignKeyErrors);
    }

    console.log('SQLITE INTEGRITY:');
    console.table(db.pragma('integrity_check'));

    // Summary
    heading('DATABASE SUMMARY');

    const tableCount = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
    `).get();

    console.log('TOTAL TABLES:', tableCount.total);

    console.log('\nINSPECTION COMPLETED.');
    console.log('This script did not modify the database.');

} catch (error) {
    console.error('\nINSPECTION ERROR:');
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
