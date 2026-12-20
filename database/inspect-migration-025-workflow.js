
const fs = require('fs');
const path = require('path');

const migrationPath = path.join(
    __dirname,
    'migrations',
    '025_supplier_management_and_purchase_orders.sql'
);

if (!fs.existsSync(migrationPath)) {
    console.error('ERROR: Migration 025 SQL file was not found.');
    process.exit(1);
}

const sql = fs.readFileSync(migrationPath, 'utf8');

console.log('\n==============================================');
console.log('MIGRATION 025 - WORKFLOW SAFEGUARD INSPECTION');
console.log('==============================================');

const tables = [
    'purchase_orders',
    'purchase_order_items',
    'goods_receipts',
    'goods_receipt_items'
];

for (const table of tables) {
    const pattern = new RegExp(
        `CREATE TABLE\\s+${table}\\s*\\([\\s\\S]*?\\n\\);`,
        'i'
    );

    const match = sql.match(pattern);

    console.log(`\n========== TABLE: ${table} ==========\n`);
    console.log(match ? match[0] : 'TABLE DEFINITION NOT FOUND');
}

const triggers = sql.match(
    /CREATE TRIGGER[\s\S]*?END\s*;/gi
) || [];

console.log('\n========== ALL MIGRATION TRIGGERS ==========');
console.log(`Total triggers found: ${triggers.length}`);

triggers.forEach((trigger, index) => {
    console.log(`\n----------------------------------------------`);
    console.log(`TRIGGER ${index + 1}`);
    console.log('----------------------------------------------');
    console.log(trigger);
});

console.log('\n========== WORKFLOW KEYWORD CHECK ==========');

const keywords = [
    'quantity_received',
    'ordered_quantity',
    'received_quantity',
    'rejected_quantity',
    'approved',
    'partially_received',
    'cancelled',
    'completed',
    'goods_receipt',
    'inventory',
    'stock_movements'
];

for (const keyword of keywords) {
    const count = (sql.match(new RegExp(keyword, 'gi')) || []).length;
    console.log(`${keyword}: ${count} occurrence(s)`);
}

console.log('\n==============================================');
console.log('INSPECTION COMPLETED - NO DATABASE CHANGES');
console.log('==============================================\n');
