const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database(':memory:');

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

function expectFailure(callback, expectedMessage) {
    let failedAsExpected = false;

    try {
        callback();
    } catch (error) {
        if (error.message.includes(expectedMessage)) {
            failedAsExpected = true;
        } else {
            throw error;
        }
    }

    if (!failedAsExpected) {
        throw new Error(
            `Expected failure containing: ${expectedMessage}`
        );
    }
}

try {
    db.pragma('foreign_keys = ON');

    // Minimal parent tables required by migration 026.
    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE suppliers (
            id INTEGER PRIMARY KEY
        );

        INSERT INTO users (id) VALUES (1), (2);
        INSERT INTO suppliers (id) VALUES (1);
    `);

    // Apply the complete migration in memory.
    const sql = fs.readFileSync(
        'database/migrations/026_financial_accounting_foundation.sql',
        'utf8'
    );

    db.exec(sql);

    // Create an open accounting period.
    db.prepare(`
        INSERT INTO accounting_periods (
            period_code,
            period_name,
            start_date,
            end_date,
            status,
            created_by
        )
        VALUES (
            'TEST-2026',
            'Section 1F Test Period',
            '2026-01-01',
            '2026-12-31',
            'open',
            1
        )
    `).run();

    const periodId = db.prepare(`
        SELECT id
        FROM accounting_periods
        WHERE period_code = 'TEST-2026'
    `).get().id;

    // Account creation helper.
    const insertAccount = db.prepare(`
        INSERT INTO chart_of_accounts (
            account_code,
            account_name,
            account_type,
            normal_balance,
            parent_account_id,
            status
        )
        VALUES (?, ?, ?, ?, ?, 'active')
    `);

    function createAccount(
        code,
        name,
        type = 'asset',
        balance = 'debit',
        parentId = null
    ) {
        return insertAccount.run(
            code,
            name,
            type,
            balance,
            parentId
        ).lastInsertRowid;
    }

    // Journal creation helper.
    const insertJournal = db.prepare(`
        INSERT INTO journal_entries (
            journal_number,
            period_id,
            entry_date,
            description,
            status,
            created_by,
            entry_source
        )
        VALUES (?, ?, '2026-06-01', ?, 'draft', 1, 'manual')
    `);

    const insertLine = db.prepare(`
        INSERT INTO journal_entry_lines (
            journal_entry_id,
            line_number,
            account_id,
            description,
            debit_paisa,
            credit_paisa
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    function createJournal(number, description) {
        return insertJournal.run(
            number,
            periodId,
            description
        ).lastInsertRowid;
    }

    function addLine(
        journalId,
        lineNumber,
        accountId,
        debit,
        credit
    ) {
        return insertLine.run(
            journalId,
            lineNumber,
            accountId,
            'Section 1F test line',
            debit,
            credit
        ).lastInsertRowid;
    }

    function postJournal(journalId) {
        db.prepare(`
            UPDATE journal_entries
            SET
                status = 'posted',
                posted_by = 1,
                posted_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(journalId);
    }

    // Initial leaf accounts.
    const cash = createAccount(
        '98001', 'Cash Account'
    );

    const income = createAccount(
        '98002', 'Sales Income', 'income', 'credit'
    );

    // Existing parent account and its child.
    const existingParent = createAccount(
        '98003', 'Existing Asset Group'
    );

    createAccount(
        '98004', 'Existing Asset Leaf',
        'asset', 'debit', existingParent
    );

    console.log('\n====================================');
    console.log('MIGRATION 026 SECTION 1F TESTS');
    console.log('====================================\n');

    // 1. New journal lines cannot use parent accounts.
    test('Journal line insert rejects a parent account', () => {
        const journal = createJournal(
            'TEST-1F-001',
            'Parent insert rejection'
        );

        expectFailure(
            () => addLine(
                journal, 1, existingParent, 10000, 0
            ),
            'Journal lines must use leaf accounts'
        );
    });

    // 2. Existing draft lines cannot be changed to parent accounts.
    test('Draft journal line update rejects a parent account', () => {
        const journal = createJournal(
            'TEST-1F-002',
            'Parent update rejection'
        );

        const line = addLine(
            journal, 1, cash, 10000, 0
        );

        expectFailure(
            () => db.prepare(`
                UPDATE journal_entry_lines
                SET account_id = ?
                WHERE id = ?
            `).run(existingParent, line),
            'Journal lines must use leaf accounts'
        );
    });

    // 3. Existing draft journal must be rechecked before posting.
    test('Posting rejects a journal whose account later becomes a parent', () => {
        const leaf = createAccount(
            '98005', 'Future Parent Account'
        );

        const journal = createJournal(
            'TEST-1F-003',
            'Posting-time leaf validation'
        );

        addLine(journal, 1, leaf, 25000, 0);
        addLine(journal, 2, income, 0, 25000);

        // Draft-only history must not prevent adding a child.
        createAccount(
            '98006',
            'New Child Account',
            'asset',
            'debit',
            leaf
        );

        expectFailure(
            () => postJournal(journal),
            'Journal cannot be posted because it contains a parent account'
        );

        const status = db.prepare(`
            SELECT status
            FROM journal_entries
            WHERE id = ?
        `).get(journal).status;

        if (status !== 'draft') {
            throw new Error(
                'Rejected journal did not remain in draft status'
            );
        }
    });

    // 4. An account with posted history cannot receive a new child.
    test('New child insert is rejected under an account with posted history', () => {
        const protectedParent = createAccount(
            '98007', 'Posted History Account'
        );

        const journal = createJournal(
            'TEST-1F-004',
            'Posted parent protection'
        );

        addLine(journal, 1, protectedParent, 30000, 0);
        addLine(journal, 2, income, 0, 30000);

        postJournal(journal);

        expectFailure(
            () => createAccount(
                '98008',
                'Forbidden Child Account',
                'asset',
                'debit',
                protectedParent
            ),
            'An account with posted journal history cannot become a parent account'
        );
    });

    // 5. An existing account cannot be moved under a parent
    //    that already has posted journal history.
    test('Parent update is rejected when target account has posted history', () => {
        const protectedParent = createAccount(
            '98009', 'Protected Target Parent'
        );

        const movableAccount = createAccount(
            '98010', 'Movable Account'
        );

        const journal = createJournal(
            'TEST-1F-005',
            'Posted parent update protection'
        );

        addLine(journal, 1, protectedParent, 40000, 0);
        addLine(journal, 2, income, 0, 40000);

        postJournal(journal);

        expectFailure(
            () => db.prepare(`
                UPDATE chart_of_accounts
                SET parent_account_id = ?
                WHERE id = ?
            `).run(protectedParent, movableAccount),
            'An account with posted journal history cannot become a parent account'
        );
    });

    // 6. Positive case: leaf accounts remain usable.
    test('Journal lines can still use a valid leaf account', () => {
        const journal = createJournal(
            'TEST-1F-006',
            'Valid leaf account'
        );

        addLine(journal, 1, cash, 15000, 0);

        const count = db.prepare(`
            SELECT COUNT(*) AS total
            FROM journal_entry_lines
            WHERE journal_entry_id = ?
              AND account_id = ?
        `).get(journal, cash).total;

        if (count !== 1) {
            throw new Error('Valid leaf account line was not inserted');
        }
    });

    // 7. Positive case: an account without posted history
    //    may receive a child.
    test('Account without posted history can receive a child', () => {
        const parent = createAccount(
            '98011', 'Unposted Parent Account'
        );

        const child = createAccount(
            '98012',
            'Allowed Child Account',
            'asset',
            'debit',
            parent
        );

        const result = db.prepare(`
            SELECT parent_account_id
            FROM chart_of_accounts
            WHERE id = ?
        `).get(child);

        if (result.parent_account_id !== parent) {
            throw new Error('Child account was not created correctly');
        }
    });

    // 8. Positive case: an account without posted history
    //    may be moved under another eligible parent.
    test('Account can be moved under a parent without posted history', () => {
        const parent = createAccount(
            '98013', 'Eligible Parent'
        );

        const child = createAccount(
            '98014', 'Movable Child'
        );

        db.prepare(`
            UPDATE chart_of_accounts
            SET parent_account_id = ?
            WHERE id = ?
        `).run(parent, child);

        const result = db.prepare(`
            SELECT parent_account_id
            FROM chart_of_accounts
            WHERE id = ?
        `).get(child);

        if (result.parent_account_id !== parent) {
            throw new Error('Account parent was not updated');
        }
    });

    console.log('\n====================================');
    console.log('SECTION 1F TEST SUMMARY');
    console.log('====================================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    console.log('\nFOREIGN KEY CHECK:');
    console.table(db.pragma('foreign_key_check'));

    console.log('\nINTEGRITY CHECK:');
    console.table(db.pragma('integrity_check'));

    if (failed > 0) {
        process.exitCode = 1;
    }

} catch (error) {
    console.error('\nTEST SETUP ERROR:');
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
