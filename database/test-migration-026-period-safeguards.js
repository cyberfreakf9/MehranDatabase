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
            `Expected operation to fail with: ${expectedMessage}`
        );
    }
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

        INSERT INTO users (id) VALUES (1);
    `);

    const sql = fs.readFileSync(
        'database/migrations/026_financial_accounting_foundation.sql',
        'utf8'
    );

    db.exec(sql);

    const insertPeriod = db.prepare(`
        INSERT INTO accounting_periods (
            period_code,
            period_name,
            start_date,
            end_date,
            status,
            created_by
        )
        VALUES (?, ?, ?, ?, ?, 1)
    `);

    // 1. Normal open period creation.
    test('New accounting period can be created as open', () => {
        insertPeriod.run(
            'TEST-OPEN',
            'Test Open Period',
            '2026-01-01',
            '2026-12-31',
            'open'
        );
    });

    // 2. Direct closed insertion must fail.
    test('Direct insertion as closed is rejected', () => {
        expectFailure(
            () => insertPeriod.run(
                'TEST-CLOSED',
                'Direct Closed Period',
                '2027-01-01',
                '2027-12-31',
                'closed'
            ),
            'New accounting periods must start as open'
        );
    });

    // 3. Direct locked insertion must fail.
    test('Direct insertion as locked is rejected', () => {
        expectFailure(
            () => db.prepare(`
                INSERT INTO accounting_periods (
                    period_code,
                    period_name,
                    start_date,
                    end_date,
                    status,
                    closed_by,
                    closed_at,
                    locked_at,
                    created_by
                )
                VALUES (
                    'TEST-LOCKED',
                    'Direct Locked Period',
                    '2028-01-01',
                    '2028-12-31',
                    'locked',
                    1,
                    CURRENT_TIMESTAMP,
                    CURRENT_TIMESTAMP,
                    1
                )
            `).run(),
            'New accounting periods must start as open'
        );
    });

    const periodId = db.prepare(`
        SELECT id
        FROM accounting_periods
        WHERE period_code = 'TEST-OPEN'
    `).get().id;

    // 4. Open -> closed is allowed.
    test('Open period can transition to closed', () => {
        db.prepare(`
            UPDATE accounting_periods
            SET
                status = 'closed',
                closed_by = 1,
                closed_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(periodId);

        const period = db.prepare(`
            SELECT status
            FROM accounting_periods
            WHERE id = ?
        `).get(periodId);

        if (period.status !== 'closed') {
            throw new Error('Period did not become closed');
        }
    });

    // 5. Closed period dates cannot change.
    test('Closed period dates cannot be changed', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE accounting_periods
                SET
                    start_date = '2026-02-01',
                    end_date = '2026-12-31'
                WHERE id = ?
            `).run(periodId),
            'Closed accounting period dates cannot be changed'
        );
    });

    // 6. Closure metadata cannot be rewritten.
    test('Closed period closure metadata is immutable', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE accounting_periods
                SET closed_at = '2026-12-20 12:00:00'
                WHERE id = ?
            `).run(periodId),
            'Accounting period closure details are immutable'
        );
    });

    // 7. Closed period can still receive ordinary notes.
    test('Closed period notes can be updated before locking', () => {
        db.prepare(`
            UPDATE accounting_periods
            SET notes = 'Reviewed and ready for locking'
            WHERE id = ?
        `).run(periodId);
    });

    // 8. Closed period cannot be reopened.
    test('Closed period cannot be reopened', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE accounting_periods
                SET status = 'open'
                WHERE id = ?
            `).run(periodId),
            'Closed periods can only be locked'
        );
    });

    // 9. Closed period cannot be deleted.
    test('Closed period cannot be deleted', () => {
        expectFailure(
            () => db.prepare(`
                DELETE FROM accounting_periods
                WHERE id = ?
            `).run(periodId),
            'Closed or locked accounting periods cannot be deleted'
        );
    });

    // 10. Closed -> locked is allowed.
    test('Closed period can transition to locked', () => {
        db.prepare(`
            UPDATE accounting_periods
            SET
                status = 'locked',
                locked_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `).run(periodId);

        const period = db.prepare(`
            SELECT status
            FROM accounting_periods
            WHERE id = ?
        `).get(periodId);

        if (period.status !== 'locked') {
            throw new Error('Period did not become locked');
        }
    });

    // 11. Locked period cannot be edited.
    test('Locked period notes cannot be modified', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE accounting_periods
                SET notes = 'Unauthorized change'
                WHERE id = ?
            `).run(periodId),
            'Locked accounting periods cannot be modified'
        );
    });

    // 12. Locked period cannot be unlocked.
    test('Locked period cannot be unlocked', () => {
        expectFailure(
            () => db.prepare(`
                UPDATE accounting_periods
                SET status = 'closed'
                WHERE id = ?
            `).run(periodId),
            'Locked accounting periods cannot be modified'
        );
    });

    // 13. Locked period cannot be deleted.
    test('Locked period cannot be deleted', () => {
        expectFailure(
            () => db.prepare(`
                DELETE FROM accounting_periods
                WHERE id = ?
            `).run(periodId),
            'Closed or locked accounting periods cannot be deleted'
        );
    });

    console.log('\n================================');
    console.log('ACCOUNTING PERIOD SAFEGUARD TESTS');
    console.log('================================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    console.log('\nDATABASE INTEGRITY:');
    console.log(db.pragma('integrity_check'));

    if (failed > 0) {
        process.exitCode = 1;
    }

} catch (error) {
    console.error('\nTEST SCRIPT ERROR:');
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
