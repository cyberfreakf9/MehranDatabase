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

// Minimal source-table fixtures for testing the accounting triggers.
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
        UNIQUE (id, supplier_id)
    );

    CREATE TABLE goods_receipts (
        id INTEGER PRIMARY KEY,
        purchase_order_id INTEGER NOT NULL,
        supplier_id INTEGER NOT NULL,
        status TEXT NOT NULL
    );

    INSERT INTO users (id) VALUES (1);
    INSERT INTO suppliers (id) VALUES (1);
    INSERT INTO orders (id) VALUES (1), (2), (3), (4), (5);
    INSERT INTO purchase_orders (id, supplier_id) VALUES (1, 1);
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
    process.exit(1);
}

// Find two active, leaf-level accounts that permit journal-line posting.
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
    console.error(
        'TEST SETUP FAILED: Could not find two active leaf accounts that allow manual posting.'
    );
    process.exit(1);
}

const debitAccountId = accounts[0].id;
const creditAccountId = accounts[1].id;

// Create an open accounting period for all journal fixtures.
db.prepare(`
    INSERT INTO accounting_periods (
        period_code,
        period_name,
        start_date,
        end_date,
        status,
        created_by
    )
    VALUES (?, ?, ?, ?, 'open', 1)
`).run(
    'TEST-2026',
    'Test Accounting Period',
    '2026-01-01',
    '2026-12-31'
);

const periodId = db.prepare(`
    SELECT id
    FROM accounting_periods
    WHERE period_code = 'TEST-2026'
`).get().id;

let journalSequence = 0;

function createJournal(entrySource, shouldPost = true, referenceId = 1) {
    journalSequence++;

    const referenceTypes = {
        sales: 'invoice',
        payment: 'payment',
        refund: 'refund',
        purchase: 'goods_receipt'
    };

    const referenceType = referenceTypes[entrySource];

    if (!referenceType) {
        throw new Error('Unknown journal entry source: ' + entrySource);
    }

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
        VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(
        `TEST-JE-${journalSequence}`,
        periodId,
        '2026-06-15',
        `Section 2C test journal ${journalSequence}`,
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

    if (shouldPost) {
        db.prepare(`
            UPDATE journal_entries
            SET status = 'posted',
                posted_by = 1,
                posted_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(journalId);
    }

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

// Source fixtures.
db.prepare(`
    INSERT INTO invoices (id, order_id, invoice_status)
    VALUES (1, 1, 'issued'), (2, 2, 'issued'), (3, 3, 'voided')
`).run();

db.prepare(`
    INSERT INTO payments (id, payment_method, payment_status)
    VALUES
        (1, 'online', 'succeeded'),
        (2, 'bank_transfer', 'succeeded'),
        (3, 'cod', 'succeeded'),
        (4, 'online', 'succeeded'),
        (5, 'online', 'pending')
`).run();

db.prepare(`
    INSERT INTO payment_events (payment_id, refund_id, event_type)
    VALUES
        (1, NULL, 'payment_succeeded'),
        (2, NULL, 'bank_transfer_verified'),
        (3, NULL, 'cod_collected'),
        (4, NULL, 'bank_transfer_verified'),
        (5, NULL, 'payment_succeeded')
`).run();

db.prepare(`
    INSERT INTO refunds (id, payment_id, refund_status)
    VALUES
        (1, 1, 'succeeded'),
        (2, 1, 'failed')
`).run();

db.prepare(`
    INSERT INTO payment_events (payment_id, refund_id, event_type)
    VALUES
        (1, 1, 'refund_succeeded'),
        (1, 2, 'refund_failed')
`).run();

db.prepare(`
    INSERT INTO goods_receipts (
        id, purchase_order_id, supplier_id, status
    )
    VALUES
        (1, 1, 1, 'completed'),
        (2, 1, 1, 'draft')
`).run();

// 1. Valid canonical source links.
test('Issued invoice can be linked to a posted sales journal', () => {
    const journalId = createJournal('sales');
    addSourceLink('invoice', 1, 'invoice_issued', journalId);
});

test('Successful online payment accepts payment_succeeded', () => {
    const journalId = createJournal('payment');
    addSourceLink('payment', 1, 'payment_succeeded', journalId);
});

test('Verified bank transfer accepts bank_transfer_verified', () => {
    const journalId = createJournal('payment', true, 2);
    addSourceLink('payment', 2, 'bank_transfer_verified', journalId);
});

test('Collected COD payment accepts cod_collected', () => {
    const journalId = createJournal('payment', true, 3);
    addSourceLink('payment', 3, 'cod_collected', journalId);
});

test('Successful refund can be linked to a posted refund journal', () => {
    const journalId = createJournal('refund');
    addSourceLink('refund', 1, 'refund_succeeded', journalId);
});

test('Completed goods receipt can be linked to a posted purchase journal', () => {
    const journalId = createJournal('purchase');
    addSourceLink('goods_receipt', 1, 'goods_receipt_completed', journalId);
});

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
});

// 2. Invalid source states and events.
test('Voided invoice cannot be linked', () => {
    const journalId = createJournal('sales', true, 3);
    expectError(() =>
        addSourceLink('invoice', 3, 'invoice_issued', journalId)
    );
});

test('Pending payment cannot be linked', () => {
    const journalId = createJournal('payment', true, 5);
    expectError(() =>
        addSourceLink('payment', 5, 'payment_succeeded', journalId)
    );
});

test('Bank transfer event cannot be used for an online payment', () => {
    const journalId = createJournal('payment', true, 4);
    expectError(() =>
        addSourceLink('payment', 4, 'bank_transfer_verified', journalId)
    );
});

test('Failed refund cannot be linked as a successful refund', () => {
    const journalId = createJournal('refund', true, 2);
    expectError(() =>
        addSourceLink('refund', 2, 'refund_succeeded', journalId)
    );
});

test('Draft goods receipt cannot be linked', () => {
    const journalId = createJournal('purchase', true, 2);
    expectError(() =>
        addSourceLink('goods_receipt', 2, 'goods_receipt_completed', journalId)
    );
});

// 3. Journal and source-link safeguards.
test('Draft journal cannot be linked to an accounting source', () => {
    const journalId = createJournal('sales', false, 2);
    expectError(() =>
        addSourceLink('invoice', 2, 'invoice_issued', journalId)
    );
});

test('Journal with mismatched entry_source cannot be linked', () => {
    const journalId = createJournal('payment', true, 2);
    expectError(() =>
        addSourceLink('invoice', 2, 'invoice_issued', journalId)
    );
});

test('One source record cannot be linked more than once', () => {
    const journalId = createJournal('sales');
    expectError(() =>
        addSourceLink('invoice', 1, 'invoice_issued', journalId)
    );
});

test('One journal cannot be linked to two source records', () => {
    const existing = db.prepare(`
        SELECT journal_entry_id
        FROM accounting_source_links
        WHERE source_type = 'invoice' AND source_id = 1
    `).get();

    expectError(() =>
        addSourceLink(
            'invoice',
            2,
            'invoice_issued',
            existing.journal_entry_id
        )
    );
});

test('Accounting source link cannot be updated', () => {
    expectError(() => {
        db.prepare(`
            UPDATE accounting_source_links
            SET event_type = 'invoice_issued'
            WHERE source_type = 'invoice' AND source_id = 1
        `).run();
    });
});

test('Accounting source link cannot be deleted', () => {
    expectError(() => {
        db.prepare(`
            DELETE FROM accounting_source_links
            WHERE source_type = 'invoice' AND source_id = 1
        `).run();
    });
});

// 4. Database integrity.
test('Foreign key check reports no violations', () => {
    const violations = db.pragma('foreign_key_check');
    if (violations.length !== 0) {
        throw new Error(JSON.stringify(violations));
    }
});

test('SQLite integrity check returns ok', () => {
    const result = db.pragma('integrity_check');
    if (result.length !== 1 || result[0].integrity_check !== 'ok') {
        throw new Error(JSON.stringify(result));
    }
});

console.log('\n----------------------------------------');
console.log(`SECTION 2C TEST RESULTS: ${passed} passed, ${failed} failed`);
console.log('----------------------------------------');

db.close();

if (failed > 0) {
    process.exit(1);
}
