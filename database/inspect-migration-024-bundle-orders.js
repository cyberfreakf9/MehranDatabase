
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'mehranautos.db');
const db = new Database(dbPath, { readonly: true });

console.log('\n============================================');
console.log('MIGRATION 024 - BUNDLE ORDER INSPECTION');
console.log('============================================\n');

try {
  const tables = db.prepare(`
    SELECT name, sql
    FROM sqlite_master
    WHERE type = 'table'
      AND (
        name LIKE '%bundle%'
        OR name LIKE '%order%'
      )
    ORDER BY name
  `).all();

  console.log('========== MATCHING TABLES ==========\n');

  if (tables.length === 0) {
    console.log('No matching tables found.');
  }

  for (const table of tables) {
    console.log('\n--------------------------------------------');
    console.log('TABLE:', table.name);
    console.log('--------------------------------------------');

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
    console.table(
      db.prepare(`PRAGMA index_list("${table.name}")`).all()
    );
  }

  console.log('\n========== MIGRATION HISTORY ==========\n');

  const migration = db.prepare(`
    SELECT *
    FROM schema_migrations
    WHERE version LIKE '%022%'
       OR version LIKE '%bundle%'
    ORDER BY applied_at
  `).all();

  console.table(migration);

  console.log('\n========== DATABASE INTEGRITY ==========\n');

  console.log(
    'Foreign key check:',
    db.prepare('PRAGMA foreign_key_check').all()
  );

  console.log(
    'Integrity check:',
    db.prepare('PRAGMA integrity_check').all()
  );

  console.log('\nINSPECTION COMPLETE - NO DATABASE CHANGES MADE.');

} catch (error) {
  console.error('\nINSPECTION FAILED:\n', error);
  process.exitCode = 1;
} finally {
  db.close();
}
