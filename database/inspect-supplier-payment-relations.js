const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

const tables = [
    'suppliers',
    'goods_receipts',
    'goods_receipt_items',
    'supplier_bills',
    'supplier_bill_items',
    'financial_accounts',
    'accounting_source_links',
    'journal_entries'
];

for (const name of tables) {
    const result = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table'
          AND name = ?
    `).get(name);

    console.log(`\n========== ${name} ==========`);

    if (result) {
        console.log(result.sql);
    } else {
        console.log('TABLE NOT FOUND');
    }
}

db.close();
