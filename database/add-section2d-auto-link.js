const fs = require('fs');

const migrationFile =
    'database/migrations/026_financial_accounting_foundation.sql';

const testFile = 'database/test-migration-026-section2d.js';

let migration = fs.readFileSync(migrationFile, 'utf8');
let tests = fs.readFileSync(testFile, 'utf8');

if (migration.includes('trg_supplier_bills_create_accounting_source_link')) {
    throw new Error('Automatic source-link trigger already exists.');
}

const trigger = `


-- Automatically create the immutable accounting source link
-- immediately after successful supplier bill approval.

CREATE TRIGGER trg_supplier_bills_create_accounting_source_link
AFTER UPDATE OF status ON supplier_bills
WHEN OLD.status = 'draft'
 AND NEW.status = 'approved'
BEGIN
    INSERT INTO accounting_source_links (
        source_type,
        source_id,
        event_type,
        journal_entry_id
    )
    SELECT
        'supplier_bill',
        NEW.id,
        'supplier_bill_approved',
        journal.id
    FROM journal_entries AS journal
    WHERE journal.entry_source = 'purchase'
      AND journal.reference_type = 'supplier_bill'
      AND journal.reference_id = NEW.id
      AND journal.status = 'posted';
END;

`;

const marker = '-- End of Section 2D supplier bill safeguards.';

if (!migration.includes(marker)) {
    throw new Error('Section 2D trigger insertion point not found.');
}

migration = migration.replace(marker, trigger + marker);

const oldTest = `test('Approved supplier bill accepts its matching accounting source link', () => {
    const journalId = createBillJournal(1);

    addSourceLink(
        'supplier_bill',
        1,
        'supplier_bill_approved',
        journalId
    );
});`;

const newTest = `test('Approved supplier bill automatically receives its accounting source link', () => {
    const link = db.prepare(\`
        SELECT source_type, source_id, event_type, journal_entry_id
        FROM accounting_source_links
        WHERE source_type = 'supplier_bill'
          AND source_id = 1
    \`).get();

    if (!link) {
        throw new Error('Automatic supplier bill source link was not created.');
    }

    if (
        link.event_type !== 'supplier_bill_approved' ||
        !link.journal_entry_id
    ) {
        throw new Error('Automatic supplier bill source link is incorrect.');
    }
});`;

if (!tests.includes(oldTest)) {
    throw new Error('Existing manual source-link test not found.');
}

tests = tests.replace(oldTest, newTest);

fs.writeFileSync(migrationFile, migration, 'utf8');
fs.writeFileSync(testFile, tests, 'utf8');

console.log('PASS: Automatic supplier bill source-link trigger added.');
console.log('PASS: Test now verifies automatic source-link creation.');
console.log('SECTION 2D AUTOMATIC ACCOUNTING LINK UPDATED.');
