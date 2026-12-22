const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

try {
    const table = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table'
          AND name = 'invoice_credit_notes'
    `).get();

    console.log('\n=== INVOICE CREDIT NOTES TABLE ===');
    console.log(table?.sql || 'TABLE NOT FOUND');

    console.log('\n=== CREDIT NOTE INDEXES ===');
    console.table(db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'index'
          AND tbl_name = 'invoice_credit_notes'
    `).all());

    console.log('\n=== CREDIT NOTE TRIGGERS ===');
    console.table(db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = 'invoice_credit_notes'
    `).all());
} finally {
    db.close();
}
