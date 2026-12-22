const fs = require('fs');

const file =
    'database/migrations/026_financial_accounting_foundation.sql';

let sql = fs.readFileSync(file, 'utf8');

const oldBlock = `    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries AS journal
            WHERE journal.entry_source = 'purchase'
              AND journal.reference_type = 'supplier_bill'
              AND journal.reference_id = NEW.id
              AND journal.status = 'posted'
        )
        THEN RAISE(
            ABORT,
            'A matching posted supplier bill journal is required'
        )
    END;`;

const newBlock = `    SELECT CASE
        WHEN (
            SELECT COUNT(*)
            FROM journal_entries AS journal
            WHERE journal.entry_source = 'purchase'
              AND journal.reference_type = 'supplier_bill'
              AND journal.reference_id = NEW.id
              AND journal.status = 'posted'
        ) <> 1
        THEN RAISE(
            ABORT,
            'Exactly one matching posted supplier bill journal is required'
        )
    END;`;

const occurrences = sql.split(oldBlock).length - 1;

if (occurrences !== 1) {
    throw new Error(
        'Expected exactly one approval validation block; found ' + occurrences
    );
}

sql = sql.replace(oldBlock, newBlock);

fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: Approval now requires exactly one matching posted journal.');
console.log('SECTION 2D JOURNAL COUNT SAFEGUARD UPDATED.');
