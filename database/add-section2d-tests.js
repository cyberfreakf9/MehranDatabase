const fs = require('fs');

const file = 'database/test-migration-026-section2d.js';
let sql = fs.readFileSync(file, 'utf8');

const anchor = "console.log('\\n----------------------------------------');";

if (!sql.includes(anchor)) {
    throw new Error('Test summary insertion point not found. No changes saved.');
}

if (sql.includes('SECTION 2D OPERATIONAL TESTS')) {
    throw new Error('Operational tests already exist. No changes saved.');
}

const tests = `
// ============================================================
// SECTION 2D OPERATIONAL TESTS
// ============================================================

// Account for completed receipt 1 before approving its bills.
const receiptJournal = createJournal(
    'purchase',
    'goods_receipt',
    1
);

addSourceLink(
    'goods_receipt',
    1,
    'goods_receipt_completed',
    receiptJournal
);

function approveBill(billId) {
    return db.prepare(\`
        UPDATE supplier_bills
        SET status = 'approved',
            approved_by = 1,
            approved_at = CURRENT_TIMESTAMP
        WHERE id = ?
    \`).run(billId);
}

function createBillJournal(billId) {
    return createJournal(
        'purchase',
        'supplier_bill',
        billId
    );
}


// 1. Valid bill approval.

test('Valid supplier bill can be approved', () => {
    createBill({
        id: 1,
        invoiceNumber: 'SUP-INV-001',
        subtotal: 50000
    });

    addBillItem(1, 1, 5, 10000);

    createBillJournal(1);
    approveBill(1);

    const bill = db.prepare(
        'SELECT status FROM supplier_bills WHERE id = 1'
    ).get();

    if (bill.status !== 'approved') {
        throw new Error('Valid supplier bill was not approved.');
    }
});


// 2. Supplier and currency validation.

test('Bill item from a different supplier is rejected', () => {
    createBill({
        id: 2,
        supplierId: 2,
        invoiceNumber: 'SUP-INV-002'
    });

    expectError(() => addBillItem(2, 1, 1, 10000));
});

test('Bill item with a different currency is rejected', () => {
    createBill({
        id: 3,
        invoiceNumber: 'SUP-INV-003',
        currency: 'USD'
    });

    expectError(() => addBillItem(3, 1, 1, 10000));
});


// 3. Receipt and accepted-quantity validation.

test('Bill item from a draft receipt is rejected', () => {
    createBill({
        id: 4,
        invoiceNumber: 'SUP-INV-004'
    });

    expectError(() => addBillItem(4, 4, 1, 10000));
});

test('Rejected and unaccepted quantities cannot be billed', () => {
    createBill({
        id: 5,
        invoiceNumber: 'SUP-INV-005'
    });

    // Receipt item 1 has 8 accepted units, not 10.
    expectError(() => addBillItem(5, 1, 9, 10000));
});


// 4. Bill totals validation.

test('Incorrect bill subtotal is rejected during approval', () => {
    createBill({
        id: 6,
        invoiceNumber: 'SUP-INV-006',
        subtotal: 49000
    });

    addBillItem(6, 1, 1, 10000);

    createBillJournal(6);

    expectError(() => approveBill(6));
});


// 5. Receipt accounting prerequisite.

test('Bill cannot be approved before its goods receipt is accounted for', () => {
    createBill({
        id: 7,
        supplierId: 2,
        invoiceNumber: 'SUP-INV-007',
        subtotal: 12000
    });

    addBillItem(7, 2, 1, 12000);

    createBillJournal(7);

    expectError(() => approveBill(7));
});


// 6. Cumulative billing quantity validation.

test('Multiple approved bills cannot exceed accepted receipt quantity', () => {
    createBill({
        id: 8,
        invoiceNumber: 'SUP-INV-008',
        subtotal: 40000
    });

    addBillItem(8, 1, 4, 10000);
    createBillJournal(8);

    // Previously approved bill 1 billed 5 units.
    // This bill would bring the total to 9, exceeding 8 accepted.
    expectError(() => approveBill(8));
});


// 7. Finalized bill protections.

test('Approved supplier bill cannot be edited', () => {
    expectError(() => {
        db.prepare(\`
            UPDATE supplier_bills
            SET notes = 'Unauthorized edit'
            WHERE id = 1
        \`).run();
    });
});

test('Approved supplier bill items cannot be deleted', () => {
    expectError(() => {
        db.prepare(\`
            DELETE FROM supplier_bill_items
            WHERE supplier_bill_id = 1
        \`).run();
    });
});

test('Supplier bills cannot be deleted', () => {
    expectError(() => {
        db.prepare(
            'DELETE FROM supplier_bills WHERE id = 1'
        ).run();
    });
});


// 8. Supplier bill journal reference validation.

test('Supplier bill source link requires an approved bill', () => {
    const journalId = createBillJournal(2);

    expectError(() =>
        addSourceLink(
            'supplier_bill',
            2,
            'supplier_bill_approved',
            journalId
        )
    );
});

test('Approved supplier bill accepts its matching accounting source link', () => {
    const journalId = createBillJournal(1);

    addSourceLink(
        'supplier_bill',
        1,
        'supplier_bill_approved',
        journalId
    );
});

`;

sql = sql.replace(anchor, tests + anchor);

fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: Operational supplier-bill tests added.');
console.log('PASS: Valid approval and invalid source conditions covered.');
console.log('PASS: Quantity, totals and finalization tests added.');
console.log('SECTION 2D OPERATIONAL TESTS ADDED.');
