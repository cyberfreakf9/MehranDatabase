const Database = require('better-sqlite3');

const db = new Database(
    'database/mehranautos.db',
    { readonly: true, fileMustExist: true }
);

try {
    for (const name of [
        'goods_receipts',
        'goods_receipt_items',
        'purchase_orders',
        'purchase_order_items'
    ]) {
        console.log(`\n========== ${name} ==========`);

        const row = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(name);

        console.log(row?.sql ?? 'TABLE NOT FOUND');
    }
} finally {
    db.close();
}
