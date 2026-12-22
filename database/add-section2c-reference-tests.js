const fs = require('fs');

const file = 'database/test-migration-026-section2c.js';
let sql = fs.readFileSync(file, 'utf8');

const anchor = `test('Completed goods receipt can be linked to a posted purchase journal', () => {
    const journalId = createJournal('purchase');
    addSourceLink('goods_receipt', 1, 'goods_receipt_completed', journalId);
});`;

const replacement = anchor + `

test('Invoice cannot use a journal referencing another invoice', () => {
    const journalId = createJournal('sales', true, 2);

    expectError(() =>
        addSourceLink('invoice', 1, 'invoice_issued', journalId)
    );
});

test('Goods receipt cannot use a journal referencing another receipt', () => {
    const journalId = createJournal('purchase', true, 999);

    expectError(() =>
        addSourceLink('goods_receipt', 1, 'goods_receipt_completed', journalId)
    );
});`;

if (!sql.includes(anchor)) {
    throw new Error('Expected insertion point not found. No changes saved.');
}

if (
    sql.includes('Invoice cannot use a journal referencing another invoice') ||
    sql.includes('Goods receipt cannot use a journal referencing another receipt')
) {
    throw new Error('One or both tests already exist. No changes saved.');
}

sql = sql.replace(anchor, replacement);

fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: Invoice mismatched-reference test added.');
console.log('PASS: Goods receipt mismatched-reference test added.');
console.log('SECTION 2C NEGATIVE TESTS ADDED.');
