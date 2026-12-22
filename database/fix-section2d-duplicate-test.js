const fs = require('fs');

const file = 'database/test-migration-026-section2d.js';
let sql = fs.readFileSync(file, 'utf8');

const oldBlock = `test('Supplier bill approval rejects duplicate matching posted journals', () => {
    createBill({
        id: 9,
        invoiceNumber: 'TEST-SUPPLIER-INV-009',
        subtotal: 10000
    });

    addBillItem(9, 1, 1, 10000);

    createBillJournal(9);
    createBillJournal(9);

    approveBill(9);
});`;

const newBlock = `test('Supplier bill approval rejects duplicate matching posted journals', () => {
    createBill({
        id: 9,
        invoiceNumber: 'TEST-SUPPLIER-INV-009',
        subtotal: 10000
    });

    addBillItem(9, 1, 1, 10000);

    createBillJournal(9);
    createBillJournal(9);

    expectError(() => approveBill(9));

    const bill = db.prepare(
        'SELECT status FROM supplier_bills WHERE id = 9'
    ).get();

    if (bill.status !== 'draft') {
        throw new Error('Bill should remain in draft status.');
    }

    const link = db.prepare(\`
        SELECT id
        FROM accounting_source_links
        WHERE source_type = 'supplier_bill'
          AND source_id = 9
    \`).get();

    if (link) {
        throw new Error('Rejected bill must not receive an accounting source link.');
    }
});`;

const occurrences = sql.split(oldBlock).length - 1;

if (occurrences !== 1) {
    throw new Error('Expected exactly one duplicate-journal test; found ' + occurrences);
}

sql = sql.replace(oldBlock, newBlock);
fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: Duplicate-journal test now expects the rejection.');
