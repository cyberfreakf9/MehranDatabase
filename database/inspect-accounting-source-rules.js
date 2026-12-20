const Database = require('better-sqlite3');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

const targets = [
    'payments',
    'payment_events',
    'refunds',
    'invoices',
    'invoice_credit_notes',
    'purchase_orders',
    'purchase_order_items',
    'stock_movements',
    'return_refunds',
    'financial_accounts',
    'journal_entries'
];

try {
    for (const name of targets) {
        const result = db.prepare(`
            SELECT type, name, sql
            FROM sqlite_master
            WHERE tbl_name = ?
              AND type IN ('table', 'index', 'trigger')
              AND sql IS NOT NULL
            ORDER BY
                CASE type
                    WHEN 'table' THEN 1
                    WHEN 'index' THEN 2
                    WHEN 'trigger' THEN 3
                END,
                name
        `).all(name);

        console.log(`\n\n========== ${name} ==========`);

        for (const item of result) {
            console.log(`\n--- ${item.type.toUpperCase()}: ${item.name} ---`);
            console.log(item.sql);
        }
    }
} finally {
    db.close();
}
