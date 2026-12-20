const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

const rows = db.prepare(`
    SELECT type, name, tbl_name, sql
    FROM sqlite_master
    WHERE type IN ('table', 'view', 'trigger')
    ORDER BY type, name
`).all();

const keywords = [
    'account', 'ledger', 'journal', 'cash', 'bank',
    'expense', 'revenue', 'receivable', 'payable',
    'financial', 'tax', 'settlement', 'reconciliation'
];

let output = 'ACCOUNTING STRUCTURE SCAN\n';
output += '=========================\n\n';

output += 'MATCHING TABLES AND VIEWS\n';
output += '------------------------\n';

for (const row of rows) {
    if (
        (row.type === 'table' || row.type === 'view') &&
        keywords.some(word => row.name.toLowerCase().includes(word))
    ) {
        output += `\n${row.type.toUpperCase()}: ${row.name}\n`;
        output += row.sql + '\n';
    }
}

output += '\nTRIGGERS ON FINANCIAL AND ORDER TABLES\n';
output += '-------------------------------------\n';

const targetTables = [
    'orders', 'order_items', 'payments', 'payment_events',
    'refunds', 'invoices', 'invoice_items',
    'invoice_credit_notes', 'purchase_orders',
    'purchase_order_items', 'goods_receipts',
    'goods_receipt_items', 'stock_movements'
];

for (const row of rows) {
    if (
        row.type === 'trigger' &&
        targetTables.includes(row.tbl_name)
    ) {
        output += `\nTRIGGER: ${row.name}\n`;
        output += `TABLE: ${row.tbl_name}\n`;
        output += row.sql + '\n';
    }
}

fs.writeFileSync(
    'database/accounting-structure-scan.txt',
    output,
    'utf8'
);

db.close();

console.log('ACCOUNTING STRUCTURE SCAN COMPLETE');
console.log('Saved: database/accounting-structure-scan.txt');
