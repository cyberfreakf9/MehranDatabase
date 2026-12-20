const Database = require('better-sqlite3');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

try {
    const tables = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND (
              name LIKE '%order%'
              OR name LIKE '%payment%'
              OR name LIKE '%refund%'
              OR name LIKE '%invoice%'
              OR name LIKE '%supplier%'
              OR name LIKE '%purchase%'
              OR name LIKE '%shipment%'
              OR name LIKE '%return%'
              OR name LIKE '%stock%'
              OR name LIKE '%expense%'
              OR name LIKE '%transaction%'
          )
        ORDER BY name
    `).all();

    console.log('\nEXISTING BUSINESS TABLES:\n');
    console.table(tables);

    for (const table of tables) {
        console.log(`\n========== ${table.name} ==========`);

        const columns = db.prepare(`
            PRAGMA table_info("${table.name}")
        `).all();

        console.table(columns.map(column => ({
            column: column.name,
            type: column.type,
            required: column.notnull,
            primary_key: column.pk,
            default: column.dflt_value
        })));
    }
} finally {
    db.close();
}
