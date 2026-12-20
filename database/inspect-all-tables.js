const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

try {
    const rows = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all();

    const output = rows.map(table =>
        `\n========== ${table.name} ==========\n${table.sql}`
    ).join('\n');

    fs.writeFileSync(
        'database/all-tables-inspection.txt',
        output,
        'utf8'
    );

    console.log('ALL-TABLE INSPECTION COMPLETE');
    console.log('Total tables:', rows.length);
    console.log('Saved: database/all-tables-inspection.txt');
} finally {
    db.close();
}
