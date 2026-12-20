
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'mehranautos.db');

if (!fs.existsSync(dbPath)) {
    throw new Error(`Database not found: ${dbPath}`);
}

const db = new Database(dbPath, {
    readonly: true,
    fileMustExist: true
});

const patterns =
    /payment|refund|invoice|supplier|purchase_order|goods_receipt|account|ledger|expense|cash|bank|transaction|credit|debit|journal|tax|receipt|stock_movement/i;

console.log('\n==========================================');
console.log('MEHRAN AUTOS FINANCIAL SYSTEM INSPECTION');
console.log('==========================================');

console.log('\nDATABASE:');
console.log(dbPath);

const tables = db.prepare(`
    SELECT name, sql
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
    ORDER BY name
`).all();

const selected = tables.filter(table =>
    patterns.test(table.name)
);

console.log('\n==========================================');
console.log('MATCHING TABLES');
console.log('==========================================');

console.table(selected.map(table => ({
    table: table.name
})));

for (const table of selected) {
    console.log('\n\n==========================================');
    console.log(`TABLE: ${table.name}`);
    console.log('==========================================');

    console.log('\nCREATE TABLE SQL:\n');
    console.log(table.sql);

    console.log('\nCOLUMNS:\n');
    console.table(
        db.prepare(`PRAGMA table_info("${table.name}")`).all()
    );

    console.log('\nFOREIGN KEYS:\n');
    console.table(
        db.prepare(`PRAGMA foreign_key_list("${table.name}")`).all()
    );

    console.log('\nINDEXES:\n');
    const indexes = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'index'
          AND tbl_name = ?
        ORDER BY name
    `).all(table.name);

    console.table(indexes);

    for (const index of indexes) {
        if (index.sql) {
            console.log(`\nINDEX SQL: ${index.name}`);
            console.log(index.sql);
        }
    }
}

console.log('\n==========================================');
console.log('RELATED TRIGGERS');
console.log('==========================================');

const triggers = db.prepare(`
    SELECT name, tbl_name, sql
    FROM sqlite_master
    WHERE type = 'trigger'
    ORDER BY tbl_name, name
`).all().filter(trigger =>
    patterns.test(trigger.tbl_name) ||
    patterns.test(trigger.name)
);

for (const trigger of triggers) {
    console.log(`\nTRIGGER: ${trigger.name}`);
    console.log(`TABLE: ${trigger.tbl_name}`);
    console.log(trigger.sql);
}

console.log('\n==========================================');
console.log('INSPECTION SUMMARY');
console.log('==========================================');

console.log(`Total database tables: ${tables.length}`);
console.log(`Financial-related tables: ${selected.length}`);
console.log(`Related triggers: ${triggers.length}`);

console.log('\nFINANCIAL SYSTEM INSPECTION COMPLETED.');

db.close();
