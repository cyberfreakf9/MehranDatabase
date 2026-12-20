const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

const names = [
    'orders',
    'order_items',
    'inventory',
    'invoices',
    'invoice_items',
    'payments',
    'refunds'
];

let output = '';

for (const name of names) {
    const row = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
    `).get(name);

    output += `\n========== ${name} ==========\n`;
    output += row ? row.sql : 'TABLE NOT FOUND';
    output += '\n';
}

fs.writeFileSync(
    'database/accounting-prerequisites-inspection.txt',
    output,
    'utf8'
);

db.close();

console.log('ACCOUNTING PREREQUISITES INSPECTION COMPLETE');
console.log('Saved: database/accounting-prerequisites-inspection.txt');
