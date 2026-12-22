const fs = require('fs');

const file = 'database/test-migration-026-section2c.js';
let sql = fs.readFileSync(file, 'utf8');

// Allow tests to override the journal reference type.
const oldHelper = `function createJournal(entrySource, shouldPost = true, referenceId = 1) {`;

const newHelper = `function createJournal(
    entrySource,
    shouldPost = true,
    referenceId = 1,
    referenceTypeOverride = null
) {`;

if (!sql.includes(oldHelper)) {
    throw new Error('Journal helper signature not found.');
}

sql = sql.replace(oldHelper, newHelper);

const oldReference = `    const referenceType = referenceTypes[entrySource];`;

const newReference = `    const referenceType =
        referenceTypeOverride || referenceTypes[entrySource];`;

if (!sql.includes(oldReference)) {
    throw new Error('Journal reference assignment not found.');
}

sql = sql.replace(oldReference, newReference);

// Add a draft supplier bill fixture.
const receiptFixture = ``).run();

// 1. Valid canonical source links.`;

const billFixture = ``).run();

db.prepare(\`
    INSERT INTO supplier_bills (
        id,
        bill_number,
        supplier_id,
        supplier_invoice_number,
        bill_date,
        currency_code,
        created_by
    )
    VALUES (
        1,
        'TEST-BILL-001',
        1,
        'SUP-INV-001',
        '2026-06-15',
        'PKR',
        1
    )
\`).run();

// 1. Valid canonical source links.`;

if (!sql.includes(receiptFixture)) {
    throw new Error('Receipt fixture insertion point not found.');
}

sql = sql.replace(receiptFixture, billFixture);

// Add negative reference and supplier-bill tests.
const testAnchor = `test('Completed goods receipt can be linked to a posted purchase journal', () => {
    const journalId = createJournal('purchase');
    addSourceLink('goods_receipt', 1, 'goods_receipt_completed', journalId);
});`;

const addedTests = testAnchor + `

test('Invoice cannot use a journal referencing another invoice', () => {
    const journalId = createJournal('sales', true, 2);
    expectError(() =>
        addSourceLink('invoice', 1, 'invoice_issued', journalId)
    );
});

test('Completed goods receipt cannot use a journal referencing another receipt', () => {
    const journalId = createJournal('purchase', true, 999);
    expectError(() =>
        addSourceLink('goods_receipt', 1, 'goods_receipt_completed', journalId)
    );
});

test('Draft supplier bill cannot be linked to accounting', () => {
    const journalId = createJournal(
        'purchase',
        true,
        1,
        'supplier_bill'
    );

    expectError(() =>
        addSourceLink('supplier_bill', 1, 'supplier_bill_approved', journalId)
    );
});`;

if (!sql.includes(testAnchor)) {
    throw new Error('Goods receipt test insertion point not found.');
}

sql = sql.replace(testAnchor, addedTests);

fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: Journal helper supports explicit reference types.');
console.log('PASS: Draft supplier bill fixture added.');
console.log('PASS: Three negative source-link tests added.');
console.log('SECTION 2C NEGATIVE TESTS UPDATED.');
