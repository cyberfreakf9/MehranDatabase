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
    if (!condition) throw new Error(message);
}

function expectError(callback, description) {
    let thrown = false;

    try {
        callback();
    } catch (error) {
        thrown = true;
    }

    assert(thrown, `Expected rejection: ${description}`);
}

try {
    db.pragma('foreign_keys = ON');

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

    const accounts = db.prepare(`
        SELECT
            fa.id,
            fa.account_type,
            fa.ledger_account_id,
            fa.bank_name,
            fa.account_title,
            fa.account_number,
            fa.branch_name,
            fa.iban,
            coa.account_code,
            coa.account_name,
            coa.control_type
        FROM financial_accounts fa
        INNER JOIN chart_of_accounts coa
            ON coa.id = fa.ledger_account_id
        ORDER BY fa.account_type
    `).all();

    const cash = accounts.find(a => a.account_type === 'cash');
    const bank = accounts.find(a => a.account_type === 'bank');

    test('Exactly two financial account records were created', () => {
        assert(accounts.length === 2,
            `Expected 2 records, found ${accounts.length}.`);
    });

    test('Cash record links to ledger account 1111', () => {
        assert(cash, 'Cash record is missing.');
        assert(cash.account_code === '1111',
            `Cash linked to ${cash.account_code}.`);
        assert(cash.control_type === 'cash',
            'Cash control type is incorrect.');
    });

    test('Bank record links to ledger account 1112', () => {
        assert(bank, 'Bank record is missing.');
        assert(bank.account_code === '1112',
            `Bank linked to ${bank.account_code}.`);
        assert(bank.control_type === 'bank',
            'Bank control type is incorrect.');
    });

    test('Initial bank details are empty and optional', () => {
        assert(
            bank.bank_name === null &&
            bank.account_title === null &&
            bank.account_number === null &&
            bank.branch_name === null &&
            bank.iban === null,
            'Expected optional bank details to be NULL initially.'
        );
    });

    test('Duplicate Cash record is rejected', () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO financial_accounts (
                    account_type,
                    ledger_account_id
                )
                VALUES ('cash', ?)
            `).run(cash.ledger_account_id);
        }, 'duplicate cash');
    });

    test('Duplicate Bank record is rejected', () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO financial_accounts (
                    account_type,
                    ledger_account_id
                )
                VALUES ('bank', ?)
            `).run(bank.ledger_account_id);
        }, 'duplicate bank');
    });

    test('Bank cannot link to the Cash ledger account', () => {
        expectError(() => {
            db.prepare(`
                INSERT INTO financial_accounts (
                    account_type,
                    ledger_account_id
                )
                VALUES ('bank', ?)
            `).run(cash.ledger_account_id);
        }, 'incorrect bank mapping');
    });

    test('Cash cannot store bank-specific details', () => {
        expectError(() => {
            db.prepare(`
                UPDATE financial_accounts
                SET bank_name = 'Test Bank'
                WHERE id = ?
            `).run(cash.id);
        }, 'cash bank details');
    });

    test('Financial account ledger mapping cannot be changed', () => {
        expectError(() => {
            db.prepare(`
                UPDATE financial_accounts
                SET ledger_account_id = ?
                WHERE id = ?
            `).run(bank.ledger_account_id, cash.id);
        }, 'ledger mapping change');
    });

    test('Financial account type cannot be changed', () => {
        expectError(() => {
            db.prepare(`
                UPDATE financial_accounts
                SET account_type = 'bank'
                WHERE id = ?
            `).run(cash.id);
        }, 'account type change');
    });

    test('Cash and Bank records cannot be deleted', () => {
        for (const account of accounts) {
            expectError(() => {
                db.prepare(`
                    DELETE FROM financial_accounts
                    WHERE id = ?
                `).run(account.id);
            }, `deleting ${account.account_type}`);
        }
    });

    test('Bank details can be updated', () => {
        db.prepare(`
            UPDATE financial_accounts
            SET
                bank_name = 'Example Bank',
                account_title = 'Mehran Autos',
                account_number = '123456789',
                branch_name = 'Karachi Main Branch',
                iban = 'PK00EXAMPLE123456789'
            WHERE id = ?
        `).run(bank.id);

        const updated = db.prepare(`
            SELECT *
            FROM financial_accounts
            WHERE id = ?
        `).get(bank.id);

        assert(updated.bank_name === 'Example Bank', 'Bank name not saved.');
        assert(updated.account_title === 'Mehran Autos', 'Account title not saved.');
        assert(updated.account_number === '123456789', 'Account number not saved.');
        assert(updated.branch_name === 'Karachi Main Branch', 'Branch not saved.');
        assert(updated.iban === 'PK00EXAMPLE123456789', 'IBAN not saved.');
    });

    test('Blank bank details are rejected', () => {
        expectError(() => {
            db.prepare(`
                UPDATE financial_accounts
                SET bank_name = '   '
                WHERE id = ?
            `).run(bank.id);
        }, 'blank bank name');
    });

    test('Foreign key check is clean', () => {
        const violations = db.pragma('foreign_key_check');
        assert(violations.length === 0,
            JSON.stringify(violations));
    });

    test('SQLite integrity check is OK', () => {
        const result = db.pragma('integrity_check');
        assert(
            result.length === 1 &&
            result[0].integrity_check === 'ok',
            JSON.stringify(result)
        );
    });

    console.log('\nFINANCIAL ACCOUNTS:');
    console.table(accounts);

} catch (error) {
    failed++;
    console.error('\nFATAL ERROR:', error.message);
} finally {
    console.log('\n====================================');
    console.log(`TEST RESULTS: ${passed} passed, ${failed} failed`);
    console.log('====================================');

    db.close();

    if (failed > 0) process.exitCode = 1;
}
