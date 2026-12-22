const fs = require('fs');

const file = 'database/test-migration-026-section1e.js';
let s = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');

function replaceExact(oldText, newText, label, expected = 1) {
    const count = s.split(oldText).length - 1;

    if (count !== expected) {
        throw new Error(
            `${label}: expected ${expected} match(es), found ${count}. No changes saved.`
        );
    }

    s = s.replaceAll(oldText, newText);
    console.log(`PATCHED: ${label} (${count})`);
}

// Capture the real IDs returned by SQLite.
replaceExact(
`    // Account 1: ordinary cash account.
    // Account 2: ordinary income account.
    // Account 3: active account that prohibits manual posting.
    // Account 4: inactive account.
    const insertAccount = db.prepare(\`
        INSERT INTO chart_of_accounts (
            account_code,
            account_name,
            account_type,
            normal_balance,
            allow_manual_posting,
            status
        )
        VALUES (?, ?, ?, ?, ?, ?)
    \`);

    insertAccount.run(
        '1000', 'Cash Account', 'asset', 'debit', 1, 'active'
    );

    insertAccount.run(
        '4000', 'Sales Income', 'income', 'credit', 1, 'active'
    );

    insertAccount.run(
        '9000', 'System Control Account', 'liability', 'credit', 0, 'active'
    );

    insertAccount.run(
        '9100', 'Inactive Account', 'asset', 'debit', 1, 'inactive'
    );`,
`    // Capture actual account IDs because the migration seeds chart accounts.
    const insertAccount = db.prepare(\`
        INSERT INTO chart_of_accounts (
            account_code,
            account_name,
            account_type,
            normal_balance,
            allow_manual_posting,
            status
        )
        VALUES (?, ?, ?, ?, ?, ?)
    \`);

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
    ).lastInsertRowid;`,
'Replace account inserts and capture IDs'
);

// Journal line account IDs.
replaceExact(
`        1,
        'Manual debit',`,
`        cashAccountId,
        'Manual debit',`,
'Manual journal cash account ID'
);

replaceExact(
`        1,
        'System debit',`,
`        cashAccountId,
        'System debit',`,
'System journal initial cash account ID'
);

replaceExact(
'updateLineAccount.run(3, systemLine);',
'updateLineAccount.run(restrictedAccountId, systemLine);',
'System journal restricted account update'
);

replaceExact(
'if (line.account_id !== 3) {',
'if (line.account_id !== restrictedAccountId) {',
'Restricted account ID assertion'
);

replaceExact(
'() => updateLineAccount.run(3, manualLine),',
'() => updateLineAccount.run(restrictedAccountId, manualLine),',
'Manual journal restricted account rejection'
);

replaceExact(
'() => updateLineAccount.run(4, systemLine),',
'() => updateLineAccount.run(inactiveAccountId, systemLine),',
'Inactive account rejection'
);

replaceExact(
`                3,
                'Restricted manual line',`,
`                restrictedAccountId,
                'Restricted manual line',`,
'Restricted manual line account ID'
);

replaceExact(
`            3,
            'Restricted system line',`,
`            restrictedAccountId,
            'Restricted system line',`,
'Restricted system line account ID'
);

replaceExact(
'              AND account_id = 3',
'              AND account_id = ?',
'Restricted account count query'
);

replaceExact(
'        `).get(systemJournal).total;',
'        `).get(systemJournal, restrictedAccountId).total;',
'Restricted account count parameter'
);

replaceExact(
`        1,
        'Cash debit',`,
`        cashAccountId,
        'Cash debit',`,
'Posted journal cash account ID'
);

replaceExact(
`        2,
        'Income credit',`,
`        incomeAccountId,
        'Income credit',`,
'Posted journal income account ID'
);

// All remaining id=1 and id=3 references were confirmed to target chart_of_accounts.
replaceExact(
'WHERE id = 1',
"WHERE account_code = '88001'",
'Cash account management references',
11
);

replaceExact(
'WHERE id = 3',
"WHERE account_code = '88900'",
'Restricted account management references',
2
);

fs.writeFileSync(file, s, 'utf8');
console.log('\nSUCCESS: All verified changes saved.');

