const Database = require('better-sqlite3');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

for (const table of ['users', 'chart_of_accounts']) {
    console.log('\n================================');
    console.log('TABLE:', table);
    console.log('================================');

    const row = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
    `).get(table);

    console.log(row ? row.sql : 'TABLE NOT FOUND');
}

db.close();
