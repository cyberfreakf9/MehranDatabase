
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'mehranautos.db');

if (!fs.existsSync(dbPath)) {
  console.error('ERROR: Database file not found:', dbPath);
  process.exit(1);
}

const db = new Database(dbPath, {
  readonly: true,
  fileMustExist: true
});

const tables = [
  'products',
  'product_variants',
  'product_images',
  'product_categories',
  'product_vehicle_compatibility',
  'shopping_carts',
  'shopping_cart_items',
  'orders',
  'order_items',
  'inventory',
  'stock_movements',
  'return_requests',
  'return_items',
  'invoices',
  'invoice_items',
  'coupons',
  'coupon_usage',
  'product_reviews',
  'review_helpful_votes'
];

function printSection(title) {
  console.log('\n' + '='.repeat(90));
  console.log(title);
  console.log('='.repeat(90));
}

try {
  printSection('MIGRATION 022 — DATABASE STRUCTURE INSPECTION');

  console.log('DATABASE:', dbPath);
  console.log('SQLITE VERSION:', db.prepare('SELECT sqlite_version() AS version').get().version);

  const existingTables = new Set(
    db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
    `).all().map(row => row.name)
  );

  for (const table of tables) {
    printSection(`TABLE: ${table}`);

    if (!existingTables.has(table)) {
      console.log('TABLE NOT FOUND');
      continue;
    }

    const definition = db.prepare(`
      SELECT sql
      FROM sqlite_master
      WHERE type = 'table'
        AND name = ?
    `).get(table);

    console.log('\nCREATE TABLE SQL:');
    console.log(definition?.sql || 'No SQL definition found');

    console.log('\nCOLUMNS:');
    console.table(
      db.prepare(`PRAGMA table_info("${table}")`).all()
    );

    console.log('\nINDEXES:');
    const indexes = db.prepare(
      `PRAGMA index_list("${table}")`
    ).all();

    console.table(indexes);

    for (const index of indexes) {
      console.log(`\nINDEX DETAILS: ${index.name}`);

      console.table(
        db.prepare(
          `PRAGMA index_info("${index.name}")`
        ).all()
      );
    }

    console.log('\nFOREIGN KEYS:');
    console.table(
      db.prepare(`PRAGMA foreign_key_list("${table}")`).all()
    );

    console.log('\nTRIGGERS:');
    const triggers = db.prepare(`
      SELECT name, sql
      FROM sqlite_master
      WHERE type = 'trigger'
        AND tbl_name = ?
      ORDER BY name
    `).all(table);

    if (triggers.length === 0) {
      console.log('No triggers found.');
    } else {
      for (const trigger of triggers) {
        console.log(`\nTRIGGER: ${trigger.name}`);
        console.log(trigger.sql);
      }
    }
  }

  printSection('DATABASE INTEGRITY CHECK');

  console.log('\nFOREIGN KEY CHECK:');
  const foreignKeyErrors = db.pragma('foreign_key_check');
  console.table(foreignKeyErrors);

  console.log('\nINTEGRITY CHECK:');
  console.table(db.pragma('integrity_check'));

  printSection('INSPECTION COMPLETED');

  console.log('This script did not modify the database.');

} catch (error) {
  console.error('\nINSPECTION FAILED:');
  console.error(error);
  process.exitCode = 1;

} finally {
  db.close();
}
