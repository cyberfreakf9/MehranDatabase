const fs = require('fs');

const file = 'database/test-migration-026-section2d.js';
let sql = fs.readFileSync(file, 'utf8');

const anchor = "console.log('\\n----------------------------------------');";

const testBlock = `
test('Supplier bill approval rejects duplicate matching posted journals', () => {
    createBill({
        id: 9,
        invoiceNumber: 'TEST-SUPPLIER-INV-009',
        subtotal: 10000
    });

    addBillItem(9, 1, 1, 10000);

    createBillJournal(9);
    createBillJournal(9);

    approveBill(9);
});

`;

if (!sql.includes(anchor)) {
    throw new Error('Test insertion point not found.');
}

if (sql.includes('rejects duplicate matching posted journals')) {
    throw new Error('Duplicate-journal test already exists.');
}

sql = sql.replace(anchor, testBlock + anchor);

fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: Duplicate-journal approval test added.');
