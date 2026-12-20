const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database(':memory:');

try {
    db.pragma('foreign_keys = ON');

    // Minimal parent tables required by Migration 026.
    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE suppliers (
            id INTEGER PRIMARY KEY
        );
    `);

    const sql = fs.readFileSync(
        'database/migrations/026_financial_accounting_foundation.sql',
        'utf8'
    );

    db.exec(sql);

    console.log('PASS: Migration SQL executed successfully.');

    const tables = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        ORDER BY name
    `).all();

    console.log('\nTABLES CREATED:');
    console.table(tables);

    const triggers = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'trigger'
        ORDER BY name
    `).all();

    console.log('\nTRIGGERS CREATED:', triggers.length);
    console.table(triggers);

    console.log('\nFOREIGN KEY CHECK:');
    console.table(db.pragma('foreign_key_check'));

    console.log('\nINTEGRITY CHECK:');
    console.log(db.pragma('integrity_check'));

} catch (error) {
    console.error('\nFAIL: Migration SQL execution failed.');
    console.error(error.message);
    process.exitCode = 1;
} finally {
    db.close();
}
