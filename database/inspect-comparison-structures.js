
const Database = require('better-sqlite3');
const path = require('path');

const db = new Database(
    path.join(__dirname, 'mehranautos.db'),
    { readonly: true }
);

const tables = [
    'products',
    'product_variants',
    'shopping_carts',
    'shopping_cart_items'
];

try {
    for (const table of tables) {
        console.log(`\n========== ${table.toUpperCase()} ==========\n`);

        const definition = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table'
            AND name = ?
        `).get(table);

        if (!definition) {
            console.log('TABLE NOT FOUND');
            continue;
        }

        console.log('TABLE DEFINITION:');
        console.log(definition.sql);

        console.log('\nCOLUMNS:');
        console.table(
            db.prepare(`PRAGMA table_info("${table}")`).all()
        );

        console.log('\nFOREIGN KEYS:');
        console.table(
            db.prepare(`PRAGMA foreign_key_list("${table}")`).all()
        );

        console.log('\nINDEXES:');
        console.table(
            db.prepare(`PRAGMA index_list("${table}")`).all()
        );
    }

    console.log('\n========== DATABASE INTEGRITY ==========\n');

    const errors = db.pragma('foreign_key_check');

    console.log(
        errors.length === 0
            ? 'PASS: No foreign key violations'
            : errors
    );

} catch (error) {
    console.error('INSPECTION ERROR:', error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
