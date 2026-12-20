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

function assert(condition, message) {
    if (!condition) {
        throw new Error(message);
    }
}

try {
    db.pragma('foreign_keys = ON');

    // Minimal parent tables required by Migration 026.
    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE suppliers (
            id INTEGER PRIMARY KEY
        );
    `);

    const migration = fs.readFileSync(
        'database/migrations/026_financial_accounting_foundation.sql',
        'utf8'
    );

    db.exec(migration);

    console.log('\nMIGRATION EXECUTED SUCCESSFULLY.');

    // Expected:
    // code, parent code, account type, normal balance,
    // is_control_account, control_type, allow_manual_posting

    const expected = [
        ['1000', null, 'asset', 'debit', 0, null, 0],
        ['2000', null, 'liability', 'credit', 0, null, 0],
        ['3000', null, 'equity', 'credit', 0, null, 0],
        ['4000', null, 'income', 'credit', 0, null, 0],
        ['5000', null, 'expense', 'debit', 0, null, 0],
        ['6000', null, 'expense', 'debit', 0, null, 0],

        ['1100', '1000', 'asset', 'debit', 0, null, 0],
        ['1200', '1000', 'asset', 'debit', 0, null, 0],
        ['2100', '2000', 'liability', 'credit', 0, null, 0],

        ['1110', '1100', 'asset', 'debit', 0, null, 0],

        ['1111', '1110', 'asset', 'debit', 1, 'cash', 0],
        ['1112', '1110', 'asset', 'debit', 1, 'bank', 0],

        ['1120', '1100', 'asset', 'debit', 1, 'accounts_receivable', 0],
        ['1130', '1100', 'asset', 'debit', 1, 'inventory', 0],
        ['1140', '1100', 'asset', 'debit', 1, 'tax_receivable', 0],
        ['2110', '2100', 'liability', 'credit', 1, 'accounts_payable', 0],
        ['2120', '2100', 'liability', 'credit', 1, 'tax_payable', 0],

        ['1210', '1200', 'asset', 'debit', 0, null, 1],

        ['3100', '3000', 'equity', 'credit', 0, null, 1],
        ['3200', '3000', 'equity', 'credit', 0, null, 1],
        ['4100', '4000', 'income', 'credit', 0, null, 1],
        ['4200', '4000', 'income', 'credit', 0, null, 1],
        ['5100', '5000', 'expense', 'debit', 0, null, 1],
        ['6100', '6000', 'expense', 'debit', 0, null, 1],
        ['6200', '6000', 'expense', 'debit', 0, null, 1],
        ['6300', '6000', 'expense', 'debit', 0, null, 1],
        ['6400', '6000', 'expense', 'debit', 0, null, 1],
        ['6500', '6000', 'expense', 'debit', 0, null, 1]
    ];

    const accounts = db.prepare(`
        SELECT
            account_code,
            account_name,
            account_type,
            normal_balance,
            parent_account_id,
            is_control_account,
            control_type,
            allow_manual_posting
        FROM chart_of_accounts
        ORDER BY account_code
    `).all();

    const accountByCode = new Map(
        accounts.map(account => [account.account_code, account])
    );

    test('Exactly 28 initial accounts were created', () => {
        assert(
            accounts.length === 28,
            `Expected 28 accounts, found ${accounts.length}.`
        );
    });

    test('All expected account codes exist exactly once', () => {
        const actualCodes = accounts.map(a => a.account_code).sort();
        const expectedCodes = expected.map(a => a[0]).sort();

        assert(
            JSON.stringify(actualCodes) === JSON.stringify(expectedCodes),
            'The actual account codes do not match the expected list.'
        );
    });

    test('Every account has the correct parent, type and settings', () => {
        for (const row of expected) {
            const [
                code,
                parentCode,
                accountType,
                normalBalance,
                isControl,
                controlType,
                allowManual
            ] = row;

            const account = accountByCode.get(code);

            assert(account, `Account ${code} is missing.`);

            let actualParentCode = null;

            if (account.parent_account_id !== null) {
                const parent = db.prepare(`
                    SELECT account_code
                    FROM chart_of_accounts
                    WHERE id = ?
                `).get(account.parent_account_id);

                assert(parent, `Parent of account ${code} does not exist.`);
                actualParentCode = parent.account_code;
            }

            assert(
                actualParentCode === parentCode,
                `Account ${code}: expected parent ${parentCode}, found ${actualParentCode}.`
            );

            assert(
                account.account_type === accountType,
                `Account ${code}: incorrect account type.`
            );

            assert(
                account.normal_balance === normalBalance,
                `Account ${code}: incorrect normal balance.`
            );

            assert(
                account.is_control_account === isControl,
                `Account ${code}: incorrect control-account setting.`
            );

            assert(
                account.control_type === controlType,
                `Account ${code}: incorrect control type.`
            );

            assert(
                account.allow_manual_posting === allowManual,
                `Account ${code}: incorrect manual-posting setting.`
            );
        }
    });

    test('Six root accounts have no parent', () => {
        const roots = accounts.filter(
            account => account.parent_account_id === null
        );

        assert(roots.length === 6, `Expected 6 root accounts, found ${roots.length}.`);
    });

    test('Only the seven intended accounts are control accounts', () => {
        const controls = accounts
            .filter(account => account.is_control_account === 1)
            .map(account => account.account_code)
            .sort();

        const expectedControls = [
            '1111', '1112', '1120', '1130', '1140', '2110', '2120'
        ].sort();

        assert(
            JSON.stringify(controls) === JSON.stringify(expectedControls),
            `Unexpected control accounts: ${controls.join(', ')}`
        );
    });

    test('Cash and Bank are the only cash/bank control accounts', () => {
        const cashBank = accounts
            .filter(account =>
                account.control_type === 'cash' ||
                account.control_type === 'bank'
            )
            .map(account => `${account.account_code}:${account.control_type}`)
            .sort();

        assert(
            JSON.stringify(cashBank) === JSON.stringify(['1111:cash', '1112:bank']),
            `Unexpected cash/bank accounts: ${cashBank.join(', ')}`
        );
    });

    test('Control accounts cannot be used for manual journal posting', () => {
        const restrictedControls = accounts.filter(
            account =>
                account.is_control_account === 1 &&
                account.allow_manual_posting !== 0
        );

        assert(
            restrictedControls.length === 0,
            'At least one control account allows manual posting.'
        );
    });

    test('Parent/group accounts cannot be used for manual posting', () => {
        const parents = db.prepare(`
            SELECT DISTINCT parent.id, parent.account_code
            FROM chart_of_accounts parent
            INNER JOIN chart_of_accounts child
                ON child.parent_account_id = parent.id
        `).all();

        const incorrectlyEnabled = parents.filter(parent => {
            const account = accountByCode.get(parent.account_code);
            return account.allow_manual_posting !== 0;
        });

        assert(
            incorrectlyEnabled.length === 0,
            'At least one parent account allows manual posting.'
        );
    });

    test('Foreign key check is clean', () => {
        const violations = db.pragma('foreign_key_check');

        assert(
            violations.length === 0,
            `Foreign key violations found: ${JSON.stringify(violations)}`
        );
    });

    test('SQLite integrity check is OK', () => {
        const result = db.pragma('integrity_check');

        assert(
            result.length === 1 && result[0].integrity_check === 'ok',
            `Integrity check failed: ${JSON.stringify(result)}`
        );
    });

    console.log('\nSEEDED CHART OF ACCOUNTS:');
    console.table(accounts.map(account => ({
        code: account.account_code,
        name: account.account_name,
        type: account.account_type,
        parent_id: account.parent_account_id,
        control: account.is_control_account,
        control_type: account.control_type,
        manual_posting: account.allow_manual_posting
    })));

} catch (error) {
    failed++;
    console.error('\nFATAL ERROR:', error.message);
} finally {
    console.log('\n====================================');
    console.log(`TEST RESULTS: ${passed} passed, ${failed} failed`);
    console.log('====================================');

    db.close();

    if (failed > 0) {
        process.exitCode = 1;
    }
}
