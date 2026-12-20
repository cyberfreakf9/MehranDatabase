
const Database = require('better-sqlite3');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');
const db = new Database(databasePath, { readonly: true });

try {
  console.log('\n========================================');
  console.log('MEHRAN AUTOS DATABASE-WIDE INSPECTION');
  console.log('========================================');

  // 1. Database overview
  const tables = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
    ORDER BY name
  `).all();

  console.log('\n1. DATABASE OVERVIEW');
  console.log('Total tables:', tables.length);

  // 2. Table-by-table summary
  console.log('\n2. COMPLETE TABLE INVENTORY');

  const inventory = [];

  for (const item of tables) {
    const table = item.name;
    const safeTable = table.replace(/"/g, '""');

    const columns = db.pragma(`table_info("${safeTable}")`);
    const foreignKeys = db.pragma(`foreign_key_list("${safeTable}")`);
    const indexes = db.pragma(`index_list("${safeTable}")`);

    const rowCount = db.prepare(
      `SELECT COUNT(*) AS total FROM "${safeTable}"`
    ).get().total;

    inventory.push({
      table,
      columns: columns.length,
      foreign_keys: foreignKeys.length,
      indexes: indexes.length,
      rows: rowCount
    });
  }

  console.table(inventory);

  // 3. All table columns
  console.log('\n3. TABLE COLUMNS');

  for (const item of tables) {
    const columns = db.pragma(
      `table_info("${item.name.replace(/"/g, '""')}")`
    );

    console.log(`\n${item.name.toUpperCase()}`);

    console.table(columns.map(column => ({
      column: column.name,
      type: column.type,
      required: column.notnull === 1 ? 'YES' : 'NO',
      primary_key: column.pk === 1 ? 'YES' : 'NO',
      default: column.dflt_value
    })));
  }

  // 4. All indexes
  console.log('\n4. INDEX INVENTORY');

  const allIndexes = db.prepare(`
    SELECT
      tbl_name AS table_name,
      name AS index_name,
      sql
    FROM sqlite_master
    WHERE type = 'index'
      AND name NOT LIKE 'sqlite_%'
    ORDER BY tbl_name, name
  `).all();

  console.table(allIndexes);

  // 5. Foreign key relationships
  console.log('\n5. FOREIGN KEY RELATIONSHIPS');

  const relationships = [];

  for (const item of tables) {
    const foreignKeys = db.pragma(
      `foreign_key_list("${item.name.replace(/"/g, '""')}")`
    );

    for (const fk of foreignKeys) {
      relationships.push({
        table: item.name,
        column: fk.from,
        references_table: fk.table,
        references_column: fk.to,
        on_delete: fk.on_delete,
        on_update: fk.on_update
      });
    }
  }

  console.table(relationships);

  // 6. Migration history
  console.log('\n6. MIGRATION HISTORY');

  const migrations = db.prepare(`
    SELECT version, applied_at
    FROM schema_migrations
    ORDER BY version
  `).all();

  console.table(migrations);
  console.log('Total applied migrations:', migrations.length);

  // 7. Foreign key integrity
  console.log('\n7. FOREIGN KEY INTEGRITY');

  const foreignKeyErrors = db.pragma('foreign_key_check');

  if (foreignKeyErrors.length === 0) {
    console.log('PASS: No foreign key violations');
  } else {
    console.log('FAIL: Foreign key violations found');
    console.table(foreignKeyErrors);
  }

  // 8. SQLite integrity
  console.log('\n8. SQLITE DATABASE INTEGRITY');

  const integrity = db.pragma('integrity_check');

  if (
    integrity.length === 1 &&
    integrity[0].integrity_check === 'ok'
  ) {
    console.log('PASS: Database integrity is OK');
  } else {
    console.log('FAIL: Database integrity problems found');
    console.table(integrity);
  }

  // 9. Final summary
  console.log('\n========================================');
  console.log('DATABASE INSPECTION SUMMARY');
  console.log('========================================');

  console.log('Total tables:', tables.length);
  console.log('Total indexes:', allIndexes.length);
  console.log('Total foreign key relationships:', relationships.length);
  console.log('Total migrations:', migrations.length);
  console.log(
    'Foreign key check:',
    foreignKeyErrors.length === 0 ? 'PASS' : 'FAIL'
  );
  console.log(
    'SQLite integrity:',
    integrity.length === 1 &&
    integrity[0].integrity_check === 'ok' ? 'PASS' : 'FAIL'
  );

  console.log('\nDATABASE-WIDE INSPECTION COMPLETE');

} catch (error) {
  console.error('\nINSPECTION FAILED:');
  console.error(error);
  process.exitCode = 1;
} finally {
  db.close();
}
