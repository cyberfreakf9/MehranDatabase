const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

try {
    for (const table of [
        'chart_of_accounts',
        'journal_entry_lines',
        'accounting_source_links'
    ]) {
        console.log(`\n========== ${table} ==========`);

        const result = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(table);

        console.log(result?.sql ?? 'TABLE NOT FOUND');
    }
} finally {
    db.close();
}
