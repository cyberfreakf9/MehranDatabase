const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

const tables = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
    ORDER BY name
`).all();

const pattern = /invoice|payment|refund|credit|tax|bank|supplier|order/i;

const selected = tables.filter(
    table => pattern.test(table.name)
);

console.log('\n====================================');
console.log('EXISTING ACCOUNTING-RELATED TABLES');
console.log('====================================');

for (const table of selected) {
    const name = table.name.replace(/"/g, '""');

    console.log(`\nTABLE: ${table.name}`);

    const columns = db.prepare(
        `PRAGMA table_info("${name}")`
    ).all();

    for (const column of columns) {
        console.log(
            `  ${column.name} | ${column.type} | ` +
            `NOT NULL: ${column.notnull} | ` +
            `PK: ${column.pk}`
        );
    }

    const foreignKeys = db.prepare(
        `PRAGMA foreign_key_list("${name}")`
    ).all();

    for (const fk of foreignKeys) {
        console.log(
            `  FK: ${fk.from} -> ${fk.table}.${fk.to}`
        );
    }
}

console.log('\n====================================');
console.log(`TOTAL MATCHING TABLES: ${selected.length}`);
console.log('====================================');

db.close();
