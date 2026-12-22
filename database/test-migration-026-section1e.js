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

    // Minimal parent tables required by the migration.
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
            'Section 1E Test Period',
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

    // Capture actual account IDs because the migration seeds chart accounts.
    const insertAccount = db.prepare(`
        INSERT INTO chart_of_accounts (
            account_code,
            account_name,
            account_type,
            normal_balance,
            allow_manual_posting,
            status
        )
        VALUES (?, ?, ?, ?, ?, ?)
    `);

    const cashAccountId = insertAccount.run(
        '88001', 'Cash Account', 'asset', 'debit', 1, 'active'
    ).lastInsertRowid;

    const incomeAccountId = insertAccount.run(
        '88002', 'Sales Income', 'income', 'credit', 1, 'active'
    ).lastInsertRowid;

    const restrictedAccountId = insertAccount.run(
        '88900', 'System Control Account', 'liability', 'credit', 0, 'active'
    ).lastInsertRowid;

    const inactiveAccountId = insertAccount.run(
        '88910', 'Inactive Account', 'asset', 'debit', 1, 'inactive'
    ).lastInsertRowid;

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
        VALUES (?, ?, '2026-06-01', ?, 'draft', 1, ?)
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

    const updateLineAccount = db.prepare(`
        UPDATE journal_entry_lines
        SET account_id = ?
        WHERE id = ?
    `);

    const manualJournal = insertJournal.run(
        'TEST-MANUAL-001',
        periodId,
        'Manual test journal',
        'manual'
    ).lastInsertRowid;

    const systemJournal = insertJournal.run(
        'TEST-SYSTEM-001',
        periodId,
        'System test journal',
        'sales'
    ).lastInsertRowid;

    // Manual journal: an ordinary account can be used.
    const manualLine = insertLine.run(
        manualJournal,
        1,
        cashAccountId,
        'Manual debit',
        10000,
        0
    ).lastInsertRowid;

    // System journal: restricted account can be used.
    const systemLine = insertLine.run(
        systemJournal,
        1,
        cashAccountId,
        'System debit',
        10000,
        0
    ).lastInsertRowid;

    // 1. System journal can change a draft line to a restricted account.
    test('System journal can update a line to a restricted account', () => {
        updateLineAccount.run(restrictedAccountId, systemLine);

        const line = db.prepare(`
            SELECT account_id
            FROM journal_entry_lines
            WHERE id = ?
        `).get(systemLine);

        if (line.account_id !== restrictedAccountId) {
            throw new Error('System journal line was not updated');
        }
    });

    // 2. Manual journal cannot change a line to a restricted account.
    test('Manual journal cannot update a line to a restricted account', () => {
        expectFailure(
            () => updateLineAccount.run(restrictedAccountId, manualLine),
            'Manual journals cannot use this account'
        );
    });

    // 3. Inactive accounts cannot be used by system journals.
    test('System journal cannot update a line to an inactive account', () => {
        expectFailure(
            () => updateLineAccount.run(inactiveAccountId, systemLine),
            'Journal line requires an active account'
        );
    });

    // 4. Manual journal cannot insert a restricted account.
    test('Manual journal cannot insert a restricted account', () => {
        expectFailure(
            () => insertLine.run(
                manualJournal,
                2,
                restrictedAccountId,
                'Restricted manual line',
                10000,
                0
            ),
            'Manual journals cannot use this account'
        );
    });

    // 5. System journal can insert a restricted account.
    test('System journal can insert a restricted account', () => {
        insertLine.run(
            systemJournal,
            2,
            restrictedAccountId,
            'Restricted system line',
            0,
            10000
        );

        const count = db.prepare(`
            SELECT COUNT(*) AS total
            FROM journal_entry_lines
            WHERE journal_entry_id = ?
              AND account_id = ?
        `).get(systemJournal, restrictedAccountId).total;

        if (count !== 2) {
            throw new Error('System account line was not inserted');
        }
    });

    // Draft journal source references can be assigned.
    test('Draft journal source references can be updated', () => {
        db.prepare(`
            UPDATE journal_entries
            SET
                reference_type = 'test_document',
                reference_id = 1
            WHERE id = ?
        `).run(manualJournal);

        const journal = db.prepare(`
            SELECT reference_type, reference_id
            FROM journal_entries
            WHERE id = ?
        `).get(manualJournal);

        if (
            journal.reference_type !== 'test_document'
            || journal.reference_id !== 1
        ) {
            throw new Error('Draft journal reference was not updated');
        }
    });

    // Create a balanced journal and post it.
    const postedJournal = insertJournal.run(
        'TEST-POSTED-001',
        periodId,
        'Posted history test',
        'manual'
    ).lastInsertRowid;

    insertLine.run(
        postedJournal,
        1,
        cashAccountId,
        'Cash debit',
        50000,
        0
    );

    insertLine.run(
        postedJournal,
        2,
        incomeAccountId,
        'Income credit',
        0,
        50000
    );

    db.prepare(`
        UPDATE journal_entries
        SET
            status = 'posted',
            posted_by = 1,
            posted_at = CURRENT_TIMESTAMP
        WHERE id = ?
    `).run(postedJournal);

    // 6. Posted journal source reference type cannot change.
    test('Posted journal reference type cannot change', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE journal_entries
                SET reference_type = 'invoice'
                WHERE id = ?
            `).run(postedJournal),
            'Posted journal source references cannot be changed'
        );
    });

    // 7. Posted journal source reference ID cannot change.
    test('Posted journal reference ID cannot change', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE journal_entries
                SET reference_id = 1
                WHERE id = ?
            `).run(postedJournal),
            'Posted journal source references cannot be changed'
        );
    });

    // 8. Posted account code cannot change.
    test('Account code cannot change after posted journal usage', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE chart_of_accounts
                SET account_code = '1001'
                WHERE account_code = '88001'
            `).run(),
            'Account identity and classification cannot change'
        );
    });

    // 7. Posted account name cannot change.
    test('Account name cannot change after posted journal usage', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE chart_of_accounts
                SET account_name = 'Renamed Cash'
                WHERE account_code = '88001'
            `).run(),
            'Account identity and classification cannot change'
        );
    });

    // 8. Posted account type cannot change.
    test('Account type cannot change after posted journal usage', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE chart_of_accounts
                SET account_type = 'expense'
                WHERE account_code = '88001'
            `).run(),
            'Account identity and classification cannot change'
        );
    });

    // 9. Posted account normal balance cannot change.
    test('Normal balance cannot change after posted journal usage', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE chart_of_accounts
                SET normal_balance = 'credit'
                WHERE account_code = '88001'
            `).run(),
            'Account identity and classification cannot change'
        );
    });

    // 10. Posted account description can change.
    test('Account description can still be updated', () => {
        db.prepare(`
            UPDATE chart_of_accounts
            SET description = 'Updated account description'
            WHERE account_code = '88001'
        `).run();

        const account = db.prepare(`
            SELECT description
            FROM chart_of_accounts
            WHERE account_code = '88001'
        `).get();

        if (account.description !== 'Updated account description') {
            throw new Error('Account description was not updated');
        }
    });

    // 11. Posted account manual-posting setting can change.
    test('Manual-posting setting can still be updated', () => {
        db.prepare(`
            UPDATE chart_of_accounts
            SET allow_manual_posting = 0
            WHERE account_code = '88001'
        `).run();

        const account = db.prepare(`
            SELECT allow_manual_posting
            FROM chart_of_accounts
            WHERE account_code = '88001'
        `).get();

        if (account.allow_manual_posting !== 0) {
            throw new Error('Manual-posting setting was not updated');
        }
    });

    // 12. Posted account can be deactivated.
    test('Posted account can be deactivated', () => {
        db.prepare(`
            UPDATE chart_of_accounts
            SET status = 'inactive'
            WHERE account_code = '88001'
        `).run();

        const account = db.prepare(`
            SELECT status
            FROM chart_of_accounts
            WHERE account_code = '88001'
        `).get();

        if (account.status !== 'inactive') {
            throw new Error('Account was not deactivated');
        }
    });

    // 13. Posted account cannot be deleted.
    test('Account with posted history cannot be deleted', () => {
        expectFailure(
            () => db.prepare(`
                DELETE FROM chart_of_accounts
                WHERE account_code = '88001'
            `).run(),
            'Accounts with posted journal history cannot be deleted'
        );
    });

    // 14. An account without posted history can be renamed.
    test('Account without posted history can be renamed', () => {
        db.prepare(`
            UPDATE chart_of_accounts
            SET account_name = 'Updated Income Account'
            WHERE account_code = '88900'
        `).run();

        const account = db.prepare(`
            SELECT account_name
            FROM chart_of_accounts
            WHERE account_code = '88900'
        `).get();

        if (account.account_name !== 'Updated Income Account') {
            throw new Error('Unused account was not renamed');
        }
    });

    console.log('\n====================================');
    console.log('MIGRATION 026 SECTION 1E SUMMARY');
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


