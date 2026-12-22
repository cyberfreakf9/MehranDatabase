const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database(':memory:');
db.pragma('foreign_keys = ON');

let passed = 0;
let failed = 0;

function test(name, callback) {
    try {
        callback();
        passed++;
        console.log(`PASS: ${name}`);
    } catch (error) {
        failed++;
        console.error(`FAIL: ${name}`);
        console.error(`      ${error.message}`);
    }
}

function expectError(callback) {
    let threw = false;

    try {
        callback();
    } catch (error) {
        threw = true;
    }

    if (!threw) {
        throw new Error('Expected an error, but the operation succeeded.');
    }
}

// Minimal operational fixtures needed by migration 026.
db.exec(`
    CREATE TABLE users (
        id INTEGER PRIMARY KEY
    );

    CREATE TABLE suppliers (
        id INTEGER PRIMARY KEY
    );

    CREATE TABLE orders (
        id INTEGER PRIMARY KEY
    );

    CREATE TABLE payments (
        id INTEGER PRIMARY KEY,
        payment_method TEXT NOT NULL,
        payment_status TEXT NOT NULL
    );

    CREATE TABLE refunds (
        id INTEGER PRIMARY KEY,
        payment_id INTEGER NOT NULL,
        refund_status TEXT NOT NULL
    );

    CREATE TABLE payment_events (
        id INTEGER PRIMARY KEY,
        payment_id INTEGER NOT NULL,
        refund_id INTEGER,
        event_type TEXT NOT NULL
    );

    CREATE TABLE invoices (
        id INTEGER PRIMARY KEY,
        order_id INTEGER NOT NULL,
        invoice_status TEXT NOT NULL
    );

    CREATE TABLE purchase_orders (
        id INTEGER PRIMARY KEY,
        supplier_id INTEGER NOT NULL,
        currency_code TEXT NOT NULL DEFAULT 'PKR',
        UNIQUE (id, supplier_id)
    );

    CREATE TABLE purchase_order_items (
        id INTEGER PRIMARY KEY,
        purchase_order_id INTEGER NOT NULL,
        UNIQUE (id, purchase_order_id)
    );

    CREATE TABLE goods_receipts (
        id INTEGER PRIMARY KEY,
        purchase_order_id INTEGER NOT NULL,
        supplier_id INTEGER NOT NULL,
        status TEXT NOT NULL,
        UNIQUE (id, purchase_order_id)
    );

    CREATE TABLE inventory (
        id INTEGER PRIMARY KEY
    );

    CREATE TABLE goods_receipt_items (
        id INTEGER PRIMARY KEY,
        goods_receipt_id INTEGER NOT NULL,
        purchase_order_id INTEGER NOT NULL,
        purchase_order_item_id INTEGER NOT NULL,
        inventory_id INTEGER NOT NULL,
        quantity_received INTEGER NOT NULL,
        quantity_accepted INTEGER NOT NULL,
        quantity_rejected INTEGER NOT NULL,
        unit_cost_paisa INTEGER NOT NULL
    );

    INSERT INTO users (id) VALUES (1);
    INSERT INTO suppliers (id) VALUES (1), (2);
    INSERT INTO orders (id) VALUES (1), (2), (3), (4), (5);
    INSERT INTO purchase_orders (
        id, supplier_id, currency_code
    ) VALUES
        (1, 1, 'PKR'),
        (2, 2, 'PKR'),
        (3, 1, 'USD');

    INSERT INTO purchase_order_items (
        id, purchase_order_id
    ) VALUES
        (1, 1),
        (2, 2),
        (3, 3);

    INSERT INTO inventory (id) VALUES (1), (2), (3);

    INSERT INTO goods_receipts (
        id, purchase_order_id, supplier_id, status
    ) VALUES
        (1, 1, 1, 'completed'),
        (2, 2, 2, 'completed'),
        (3, 3, 1, 'completed'),
        (4, 1, 1, 'draft');

    INSERT INTO goods_receipt_items (
        id,
        goods_receipt_id,
        purchase_order_id,
        purchase_order_item_id,
        inventory_id,
        quantity_received,
        quantity_accepted,
        quantity_rejected,
        unit_cost_paisa
    ) VALUES
        (1, 1, 1, 1, 1, 10, 8, 2, 10000),
        (2, 2, 2, 2, 2, 5, 5, 0, 12000),
        (3, 3, 3, 3, 3, 4, 4, 0, 15000),
        (4, 4, 1, 1, 1, 3, 3, 0, 10000);
`);

try {
    const migration = fs.readFileSync(
        'database/migrations/026_financial_accounting_foundation.sql',
        'utf8'
    );

    db.exec(migration);
    console.log('MIGRATION EXECUTED SUCCESSFULLY.\n');
} catch (error) {
    console.error('MIGRATION EXECUTION FAILED:');
    console.error(error.message);
    db.close();
    process.exit(1);
}

// Find two active leaf-level accounts for balanced journal fixtures.
const accounts = db.prepare(`
    SELECT account.id
    FROM chart_of_accounts AS account
    WHERE account.status = 'active'
      AND account.allow_manual_posting = 1
      AND NOT EXISTS (
          SELECT 1
          FROM chart_of_accounts AS child
          WHERE child.parent_account_id = account.id
      )
    ORDER BY account.id
    LIMIT 2
`).all();

if (accounts.length !== 2) {
    console.error('TEST SETUP FAILED: Could not find two eligible accounts.');
    db.close();
    process.exit(1);
}

const debitAccountId = accounts[0].id;
const creditAccountId = accounts[1].id;

db.prepare(`
    INSERT INTO accounting_periods (
        period_code,
        period_name,
        start_date,
        end_date,
        status,
        created_by
    )
    VALUES ('TEST-2026', 'Test Period', '2026-01-01',
            '2026-12-31', 'open', 1)
`).run();

const periodId = db.prepare(`
    SELECT id
    FROM accounting_periods
    WHERE period_code = 'TEST-2026'
`).get().id;

let journalSequence = 0;

function createJournal(entrySource, referenceType = null, referenceId = null) {
    journalSequence++;

    const result = db.prepare(`
        INSERT INTO journal_entries (
            journal_number,
            period_id,
            entry_date,
            description,
            reference_type,
            reference_id,
            created_by,
            entry_source
        )
        VALUES (?, ?, '2026-06-15', ?, ?, ?, 1, ?)
    `).run(
        `TEST-JE-${journalSequence}`,
        periodId,
        `Section 2D test journal ${journalSequence}`,
        referenceType,
        referenceId,
        entrySource
    );

    const journalId = Number(result.lastInsertRowid);

    db.prepare(`
        INSERT INTO journal_entry_lines (
            journal_entry_id,
            line_number,
            account_id,
            description,
            debit_paisa,
            credit_paisa
        )
        VALUES
            (?, 1, ?, 'Test debit', 10000, 0),
            (?, 2, ?, 'Test credit', 0, 10000)
    `).run(
        journalId,
        debitAccountId,
        journalId,
        creditAccountId
    );

    db.prepare(`
        UPDATE journal_entries
        SET status = 'posted',
            posted_by = 1,
            posted_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(journalId);

    return journalId;
}

function addSourceLink(sourceType, sourceId, eventType, journalId) {
    return db.prepare(`
        INSERT INTO accounting_source_links (
            source_type,
            source_id,
            event_type,
            journal_entry_id
        )
        VALUES (?, ?, ?, ?)
    `).run(sourceType, sourceId, eventType, journalId);
}

function createBill({
    id,
    supplierId = 1,
    invoiceNumber,
    currency = 'PKR',
    subtotal = 0,
    discount = 0,
    tax = 0,
    shipping = 0,
    other = 0,
    total,
    status = 'draft'
}) {
    const grandTotal = total ?? (
        subtotal - discount + tax + shipping + other
    );

    return db.prepare(`
        INSERT INTO supplier_bills (
            id,
            bill_number,
            supplier_id,
            supplier_invoice_number,
            bill_date,
            currency_code,
            subtotal_paisa,
            discount_paisa,
            tax_paisa,
            shipping_cost_paisa,
            other_charges_paisa,
            grand_total_paisa,
            status,
            created_by
        )
        VALUES (?, ?, ?, ?, '2026-06-15', ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
        id,
        `TEST-BILL-${id}`,
        supplierId,
        invoiceNumber,
        currency,
        subtotal,
        discount,
        tax,
        shipping,
        other,
        grandTotal,
        status
    );
}

function addBillItem(
    billId,
    receiptItemId,
    quantity,
    unitCost,
    discount = 0,
    tax = 0
) {
    return db.prepare(`
        INSERT INTO supplier_bill_items (
            supplier_bill_id,
            goods_receipt_item_id,
            quantity_billed,
            unit_cost_paisa,
            discount_paisa,
            tax_paisa
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(
        billId,
        receiptItemId,
        quantity,
        unitCost,
        discount,
        tax
    );
}

// Basic migration and fixture checks.
test('GRNI account 2130 was seeded', () => {
    const account = db.prepare(`
        SELECT id
        FROM chart_of_accounts
        WHERE account_code = '2130'
          AND control_type = 'goods_received_not_invoiced'
    `).get();

    if (!account) throw new Error('GRNI account 2130 not found.');
});

test('Supplier bill tables were created', () => {
    for (const table of ['supplier_bills', 'supplier_bill_items']) {
        const result = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table' AND name = ?
        `).get(table);

        if (!result) throw new Error(`${table} was not created.`);
    }
});

test('Receipt fixtures contain accepted and rejected quantities', () => {
    const item = db.prepare(`
        SELECT quantity_accepted, quantity_rejected
        FROM goods_receipt_items
        WHERE id = 1
    `).get();

    if (
        item.quantity_accepted !== 8 ||
        item.quantity_rejected !== 2
    ) {
        throw new Error('Receipt quantity fixture is incorrect.');
    }
});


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
    return db.prepare(`
        UPDATE supplier_bills
        SET status = 'approved',
            approved_by = 1,
            approved_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(billId);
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
        db.prepare(`
            UPDATE supplier_bills
            SET notes = 'Unauthorized edit'
            WHERE id = 1
        `).run();
    });
});

test('Approved supplier bill items cannot be deleted', () => {
    expectError(() => {
        db.prepare(`
            DELETE FROM supplier_bill_items
            WHERE supplier_bill_id = 1
        `).run();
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

test('Approved supplier bill automatically receives its accounting source link', () => {
    const link = db.prepare(`
        SELECT source_type, source_id, event_type, journal_entry_id
        FROM accounting_source_links
        WHERE source_type = 'supplier_bill'
          AND source_id = 1
    `).get();

    if (!link) {
        throw new Error('Automatic supplier bill source link was not created.');
    }

    if (
        link.event_type !== 'supplier_bill_approved' ||
        !link.journal_entry_id
    ) {
        throw new Error('Automatic supplier bill source link is incorrect.');
    }
});


test('Supplier bill approval rejects duplicate matching posted journals', () => {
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

    const link = db.prepare(`
        SELECT id
        FROM accounting_source_links
        WHERE source_type = 'supplier_bill'
          AND source_id = 9
    `).get();

    if (link) {
        throw new Error('Rejected bill must not receive an accounting source link.');
    }
});

console.log('\n----------------------------------------');
console.log(`SECTION 2D FOUNDATION RESULTS: ${passed} passed, ${failed} failed`);
console.log('----------------------------------------');

db.close();

if (failed > 0) process.exit(1);
