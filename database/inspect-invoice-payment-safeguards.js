const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

const targets = [
    'invoices',
    'invoice_items',
    'invoice_credit_notes',
    'payments',
    'payment_events',
    'refunds',
    'return_refunds'
];

const placeholders = targets.map(() => '?').join(', ');

const objects = db.prepare(`
    SELECT type, name, tbl_name, sql
    FROM sqlite_master
    WHERE type IN ('table', 'index', 'trigger')
      AND (
          tbl_name IN (${placeholders})
          OR (
              type = 'trigger'
              AND (
                  ${targets.map(() => 'sql LIKE ?').join(' OR ')}
              )
          )
      )
    ORDER BY
        CASE type
            WHEN 'table' THEN 1
            WHEN 'index' THEN 2
            WHEN 'trigger' THEN 3
        END,
        tbl_name,
        name
`).all(
    ...targets,
    ...targets.map(name => `%${name}%`)
);

console.log('\n====================================');
console.log('INVOICE AND PAYMENT SCHEMA DETAILS');
console.log('====================================');

for (const object of objects) {
    console.log(`\n========== ${object.type.toUpperCase()}: ${object.name} ==========\n`);
    console.log(object.sql || '(No SQL definition)');
}

console.log('\n====================================');
console.log(`TOTAL OBJECTS: ${objects.length}`);
console.log('====================================');

db.close();
