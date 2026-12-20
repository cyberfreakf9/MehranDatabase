const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'mehranautos.db');
const db = new Database(dbPath, { readonly: true });

const tables = [
    'users',
    'products',
    'product_variants',
    'inventory',
    'notifications',
    'notification_deliveries',
    'notification_events'
];

console.log('\n============================================');
console.log('MIGRATION 023 - PREREQUISITE INSPECTION');
console.log('============================================');

for (const table of tables) {
    console.log(`\n========== ${table.toUpperCase()} ==========`);

    const exists = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
    `).get(table);

    if (!exists) {
        console.log('TABLE NOT FOUND');
        continue;
    }

    console.log('\nTABLE DEFINITION:');
    console.log(exists.sql);

    console.log('\nCOLUMNS:');
    console.table(db.prepare(`PRAGMA table_info("${table}")`).all());

    console.log('\nFOREIGN KEYS:');
    console.table(db.prepare(`PRAGMA foreign_key_list("${table}")`).all());

    console.log('\nINDEXES:');
    console.table(db.prepare(`PRAGMA index_list("${table}")`).all());
}

console.log('\n============================================');
console.log('INSPECTION COMPLETE');
console.log('============================================');

db.close();