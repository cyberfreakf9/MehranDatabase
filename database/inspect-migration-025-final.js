
const Database = require('better-sqlite3');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, 'mehranautos.db');

if (!fs.existsSync(dbPath)) {
    console.error('ERROR: Database file not found:', dbPath);
    process.exit(1);
}

const db = new Database(dbPath, { readonly: true });
db.pragma('foreign_keys = ON');

function section(title) {
    console.log('\n' + '='.repeat(70));
    console.log(title);
    console.log('='.repeat(70));
}

function inspectTable(tableName) {
    section(`TABLE: ${tableName}`);

    const table = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
    `).get(tableName);

    if (!table) {
        console.log('TABLE NOT FOUND');
        return;
    }

    console.log('\nCREATE TABLE SQL:\n');
    console.log(table.sql);

    console.log('\nCOLUMNS:');
    console.table(db.prepare(
        `PRAGMA table_info("${tableName}")`
    ).all());

    console.log('\nINDEXES:');
    const indexes = db.prepare(
        `PRAGMA index_list("${tableName}")`
    ).all();

    console.table(indexes);

    for (const index of indexes) {
        const details = db.prepare(
            `PRAGMA index_info("${index.name}")`
        ).all();

        console.log(`\nINDEX DETAILS: ${index.name}`);
        console.table(details);

        const indexSql = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'index' AND name = ?
        `).get(index.name);

        if (indexSql?.sql) {
            console.log('INDEX SQL:');
            console.log(indexSql.sql);
        }
    }

    console.log('\nFOREIGN KEYS:');
    console.table(db.prepare(
        `PRAGMA foreign_key_list("${tableName}")`
    ).all());

    console.log('\nTRIGGERS:');
    const triggers = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger' AND tbl_name = ?
        ORDER BY name
    `).all(tableName);

    if (triggers.length === 0) {
        console.log('No triggers.');
    } else {
        for (const trigger of triggers) {
            console.log(`\nTRIGGER: ${trigger.name}`);
            console.log(trigger.sql);
        }
    }

    console.log('\nROW COUNT:');
    console.log(
        db.prepare(`SELECT COUNT(*) AS count FROM "${tableName}"`).get()
    );
}

try {
    section('MIGRATION 025 - FINAL PREREQUISITE INSPECTION');

    console.log('DATABASE:', dbPath);
    console.log('SQLITE VERSION:', db.prepare(
        'SELECT sqlite_version() AS version'
    ).get());

    section('MIGRATION HISTORY');

    const historyExists = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name = 'schema_migrations'
    `).get();

    if (historyExists) {
        console.table(db.prepare(`
            SELECT *
            FROM schema_migrations
            ORDER BY version DESC
            LIMIT 10
        `).all());
    } else {
        console.log('schema_migrations table not found.');
    }

    section('POTENTIAL SUPPLIER / PURCHASING TABLES');

    const matchingTables = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'table'
          AND (
              name LIKE '%supplier%'
              OR name LIKE '%vendor%'
              OR name LIKE '%purchase%'
              OR name LIKE '%receipt%'
              OR name LIKE '%goods_received%'
          )
        ORDER BY name
    `).all();

    if (matchingTables.length === 0) {
        console.log('No matching tables found.');
    } else {
        for (const table of matchingTables) {
            console.log('\nTABLE:', table.name);
            console.log(table.sql);
        }
    }

    section('ALL DATABASE TABLE NAMES');

    console.table(db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all());

    inspectTable('inventory');
    inspectTable('stock_movements');
    inspectTable('products');
    inspectTable('product_variants');
    inspectTable('users');

    section('DATABASE INTEGRITY');

    console.log('FOREIGN KEY CHECK:');
    console.table(db.pragma('foreign_key_check'));

    console.log('INTEGRITY CHECK:');
    console.table(db.pragma('integrity_check'));

    section('INSPECTION COMPLETE');
    console.log('Read-only inspection. No database changes made.');
} catch (error) {
    console.error('\nINSPECTION FAILED:');
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
