const Database = require('better-sqlite3');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

console.log('\nCHART OF ACCOUNTS:');

console.table(db.prepare(`
    SELECT
        id,
        account_code,
        account_name,
        account_type,
        normal_balance,
        parent_account_id,
        is_control_account,
        control_type,
        allow_manual_posting,
        status
    FROM chart_of_accounts
    ORDER BY account_code
`).all());

db.close();
