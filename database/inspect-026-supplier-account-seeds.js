const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database(':memory:');

try {
    db.exec(fs.readFileSync(
        'database/migrations/026_financial_accounting_foundation.sql',
        'utf8'
    ));

    console.table(db.prepare(`
        SELECT
            account_code,
            account_name,
            account_type,
            control_type,
            is_control_account,
            allow_manual_posting,
            status
        FROM chart_of_accounts
        WHERE account_code IN (
            '1130', '1140', '2110', '2130', '6600', '6700'
        )
        ORDER BY account_code
    `).all());
} finally {
    db.close();
}
