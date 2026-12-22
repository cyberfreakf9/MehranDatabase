const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

try {
    for (const name of ['payment_events', 'refunds']) {
        const result = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(name);

        console.log(`\n=== ${name.toUpperCase()} ===`);
        console.log(result?.sql || 'TABLE NOT FOUND');
    }

    console.log('\n=== PAYMENT EVENT TRIGGERS ===');
    console.table(db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = 'payment_events'
    `).all());
} finally {
    db.close();
}
