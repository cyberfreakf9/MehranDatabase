const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

const tables = [
    'suppliers',
    'supplier_bills',
    'supplier_bill_items',
    'financial_accounts',
    'journal_entries',
    'journal_entry_lines'
];

for (const name of tables) {
    const result = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table'
          AND name = ?
    `).get(name);

    console.log('\n========================================');
    console.log('TABLE:', name);
    console.log('========================================');
    console.log(result ? result.sql : 'NOT FOUND');
}

db.close();
