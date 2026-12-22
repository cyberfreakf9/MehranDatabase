const fs = require('fs');

const migrationFile =
    'database/migrations/026_financial_accounting_foundation.sql';

const testFile =
    'database/test-migration-026-section1e.js';

let migration = fs.readFileSync(migrationFile, 'utf8');
let tests = fs.readFileSync(testFile, 'utf8');

function replaceOnce(source, oldText, newText, label) {
    const count = source.split(oldText).length - 1;

    if (count !== 1) {
        throw new Error(
            `${label}: expected exactly 1 match, found ${count}`
        );
    }

    return source.replace(oldText, newText);
}

// 1. Add posted journal source-reference protection.
migration = replaceOnce(
    migration,
    '-- Reversal references cannot be changed after creation.',
    `-- Source document references cannot change after a journal is posted.

CREATE TRIGGER trg_journal_entries_posted_source_reference_immutable
BEFORE UPDATE OF reference_type, reference_id ON journal_entries
WHEN OLD.status = 'posted'
     AND (
         NEW.reference_type IS NOT OLD.reference_type
         OR NEW.reference_id IS NOT OLD.reference_id
     )
BEGIN
    SELECT RAISE(
        ABORT,
        'Posted journal source references cannot be changed'
    );
END;


-- Reversal references cannot be changed after creation.`,
    'Migration trigger insertion'
);

// 2. Test that draft references can be updated.
tests = replaceOnce(
    tests,
    '    // Create a balanced journal and post it.',
    `    // Draft journal source references can be assigned.
    test('Draft journal source references can be updated', () => {
        db.prepare(\`
            UPDATE journal_entries
            SET
                reference_type = 'test_document',
                reference_id = 1
            WHERE id = ?
        \`).run(manualJournal);

        const journal = db.prepare(\`
            SELECT reference_type, reference_id
            FROM journal_entries
            WHERE id = ?
        \`).get(manualJournal);

        if (
            journal.reference_type !== 'test_document'
            || journal.reference_id !== 1
        ) {
            throw new Error('Draft journal reference was not updated');
        }
    });

    // Create a balanced journal and post it.`,
    'Draft reference test insertion'
);

// 3. Test that posted references cannot be changed.
tests = replaceOnce(
    tests,
    `    // 6. Posted account code cannot change.`,
    `    // 6. Posted journal source reference type cannot change.
    test('Posted journal reference type cannot change', () => {
        expectFailure(
            () => db.prepare(\`
                UPDATE journal_entries
                SET reference_type = 'invoice'
                WHERE id = ?
            \`).run(postedJournal),
            'Posted journal source references cannot be changed'
        );
    });

    // 7. Posted journal source reference ID cannot change.
    test('Posted journal reference ID cannot change', () => {
        expectFailure(
            () => db.prepare(\`
                UPDATE journal_entries
                SET reference_id = 1
                WHERE id = ?
            \`).run(postedJournal),
            'Posted journal source references cannot be changed'
        );
    });

    // 8. Posted account code cannot change.`,
    'Posted reference tests insertion'
);

fs.writeFileSync(migrationFile, migration, 'utf8');
fs.writeFileSync(testFile, tests, 'utf8');

console.log('PASS: Posted journal reference trigger added.');
console.log('PASS: Draft reference test added.');
console.log('PASS: Posted reference tests added.');
console.log('Migration 026 has NOT been applied to the actual database.');
