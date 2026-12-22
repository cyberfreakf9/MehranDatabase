const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

try {
    for (const name of ['refunds', 'return_refunds']) {
        const table = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(name);

        console.log(`\n=== ${name.toUpperCase()} TABLE ===`);
        console.log(table?.sql || 'TABLE NOT FOUND');
    }

    console.log('\n=== REFUND-RELATED TRIGGERS ===');
    console.table(db.prepare(`
        SELECT name, tbl_name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND (
              lower(sql) LIKE '%refund%'
              OR lower(sql) LIKE '%credit_note%'
          )
    `).all());
} finally {
    db.close();
}
