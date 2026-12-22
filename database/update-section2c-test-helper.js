const fs = require('fs');

const file = 'database/test-migration-026-section2c.js';
let sql = fs.readFileSync(file, 'utf8');

const oldHelper = `function createJournal(entrySource, shouldPost = true) {
    journalSequence++;

    const result = db.prepare(\`
        INSERT INTO journal_entries (
            journal_number,
            period_id,
            entry_date,
            description,
            created_by,
            entry_source
        )
        VALUES (?, ?, ?, ?, 1, ?)
    \`).run(
        \`TEST-JE-\${journalSequence}\`,
        periodId,
        '2026-06-15',
        \`Section 2C test journal \${journalSequence}\`,
        entrySource
    );`;

const newHelper = `function createJournal(entrySource, shouldPost = true, referenceId = 1) {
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

    const result = db.prepare(\`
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
    \`).run(
        \`TEST-JE-\${journalSequence}\`,
        periodId,
        '2026-06-15',
        \`Section 2C test journal \${journalSequence}\`,
        referenceType,
        referenceId,
        entrySource
    );`;

if (!sql.includes(oldHelper)) {
    throw new Error('Original createJournal helper not found. No changes made.');
}

sql = sql.replace(oldHelper, newHelper);

const replacements = [
    [
        "test('Voided invoice cannot be linked', () => {\n    const journalId = createJournal('sales');",
        "test('Voided invoice cannot be linked', () => {\n    const journalId = createJournal('sales', true, 3);"
    ],
    [
        "test('Pending payment cannot be linked', () => {\n    const journalId = createJournal('payment');",
        "test('Pending payment cannot be linked', () => {\n    const journalId = createJournal('payment', true, 5);"
    ],
    [
        "test('Bank transfer event cannot be used for an online payment', () => {\n    const journalId = createJournal('payment');",
        "test('Bank transfer event cannot be used for an online payment', () => {\n    const journalId = createJournal('payment', true, 4);"
    ],
    [
        "test('Failed refund cannot be linked as a successful refund', () => {\n    const journalId = createJournal('refund');",
        "test('Failed refund cannot be linked as a successful refund', () => {\n    const journalId = createJournal('refund', true, 2);"
    ],
    [
        "test('Draft goods receipt cannot be linked', () => {\n    const journalId = createJournal('purchase');",
        "test('Draft goods receipt cannot be linked', () => {\n    const journalId = createJournal('purchase', true, 2);"
    ],
    [
        "test('Draft journal cannot be linked to an accounting source', () => {\n    const journalId = createJournal('sales', false);",
        "test('Draft journal cannot be linked to an accounting source', () => {\n    const journalId = createJournal('sales', false, 2);"
    ],
    [
        "test('Journal with mismatched entry_source cannot be linked', () => {\n    const journalId = createJournal('payment');",
        "test('Journal with mismatched entry_source cannot be linked', () => {\n    const journalId = createJournal('payment', true, 2);"
    ]
];

for (const [before, after] of replacements) {
    if (!sql.includes(before)) {
        throw new Error('Expected test block not found. No changes saved.');
    }
    sql = sql.replace(before, after);
}

fs.writeFileSync(file, sql, 'utf8');
console.log('PASS: Journal helper now records source references.');
console.log('PASS: Test cases use their matching source record IDs.');
console.log('SECTION 2C TEST HELPER UPDATED.');
