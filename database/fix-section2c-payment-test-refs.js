const fs = require('fs');

const file = 'database/test-migration-026-section2c.js';
let sql = fs.readFileSync(file, 'utf8');

const changes = [
    {
        oldText: "test('Verified bank transfer accepts bank_transfer_verified', () => {\n    const journalId = createJournal('payment');",
        newText: "test('Verified bank transfer accepts bank_transfer_verified', () => {\n    const journalId = createJournal('payment', true, 2);"
    },
    {
        oldText: "test('Collected COD payment accepts cod_collected', () => {\n    const journalId = createJournal('payment');",
        newText: "test('Collected COD payment accepts cod_collected', () => {\n    const journalId = createJournal('payment', true, 3);"
    }
];

for (const change of changes) {
    if (!sql.includes(change.oldText)) {
        throw new Error('Expected test case not found. No changes saved.');
    }
    sql = sql.replace(change.oldText, change.newText);
}

fs.writeFileSync(file, sql, 'utf8');
console.log('PASS: Bank transfer test now references payment 2.');
console.log('PASS: COD test now references payment 3.');
