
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

function printSection(title) {
    console.log('\n' + '='.repeat(65));
    console.log(title);
    console.log('='.repeat(65));
}

try {
    printSection('MIGRATION 025 - PREREQUISITE INSPECTION');

    console.log('\nDATABASE FILE:');
    console.log(dbPath);

    console.log('\nSQLITE VERSION:');
    console.log(db.prepare('SELECT sqlite_version() AS version').get());

    // Migration history
    printSection('MIGRATION HISTORY');

    const historyTable = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name = 'schema_migrations'
    `).get();

    if (historyTable) {
        const migrations = db.prepare(`
            SELECT *
            FROM schema_migrations
            ORDER BY version DESC
            LIMIT 10
        `).all();

        console.table(migrations);
    } else {
        console.log('schema_migrations table not found.');
    }

    // Find relevant tables dynamically
    printSection('RELEVANT DATABASE TABLES');

    const allTables = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all().map(row => row.name);

    const keywords = [
        'supplier',
        'purchase',
        'receipt',
        'vendor',
        'inventory',
        'stock',
        'product',
        'variant',
        'user',
        'warehouse'
    ];

    const relevantTables = allTables.filter(table =>
        keywords.some(keyword => table.toLowerCase().includes(keyword))
    );

    console.log('TOTAL DATABASE TABLES:', allTables.length);
    console.log('RELEVANT TABLES FOUND:', relevantTables.length);
    console.table(relevantTables.map(name => ({ table_name: name })));

    // Inspect each relevant table
    for (const tableName of relevantTables) {
        printSection(`TABLE: ${tableName}`);

        const tableInfo = db.prepare(`
            SELECT sql
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(tableName);

        console.log('\nCREATE TABLE SQL:\n');
        console.log(tableInfo?.sql || 'SQL definition unavailable.');

        console.log('\nCOLUMNS:');
        console.table(
            db.pragma(`table_info("${tableName}")`)
        );

        console.log('\nINDEXES:');
        const indexes = db.pragma(`index_list("${tableName}")`);
        console.table(indexes);

        for (const index of indexes) {
            console.log(`\nINDEX DETAILS: ${index.name}`);
            console.table(
                db.pragma(`index_info("${index.name}")`)
            );

            const indexSQL = db.prepare(`
                SELECT sql
                FROM sqlite_master
                WHERE type = 'index'
                  AND name = ?
            `).get(index.name);

            if (indexSQL?.sql) {
                console.log('INDEX SQL:');
                console.log(indexSQL.sql);
            }
        }

        console.log('\nFOREIGN KEYS:');
        console.table(
            db.pragma(`foreign_key_list("${tableName}")`)
        );

        console.log('\nTRIGGERS:');
        const triggers = db.prepare(`
            SELECT name, sql
            FROM sqlite_master
            WHERE type = 'trigger'
              AND tbl_name = ?
            ORDER BY name
        `).all(tableName);

        if (triggers.length > 0) {
            for (const trigger of triggers) {
                console.log(`\nTRIGGER: ${trigger.name}`);
                console.log(trigger.sql);
            }
        } else {
            console.log('No triggers.');
        }

        // Show row count
        const count = db.prepare(
            `SELECT COUNT(*) AS total FROM "${tableName}"`
        ).get();

        console.log('\nROW COUNT:', count.total);
    }

    // Inspect all triggers that may affect inventory and orders
    printSection('INVENTORY / ORDER RELATED TRIGGERS');

    const relevantTriggers = db.prepare(`
        SELECT name, tbl_name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND (
              lower(tbl_name) LIKE '%inventory%'
              OR lower(tbl_name) LIKE '%stock%'
              OR lower(tbl_name) LIKE '%order%'
              OR lower(tbl_name) LIKE '%product%'
              OR lower(tbl_name) LIKE '%reservation%'
          )
        ORDER BY tbl_name, name
    `).all();

    if (relevantTriggers.length > 0) {
        for (const trigger of relevantTriggers) {
            console.log(`\nTRIGGER: ${trigger.name}`);
            console.log('TABLE:', trigger.tbl_name);
            console.log(trigger.sql);
        }
    } else {
        console.log('No matching triggers found.');
    }

    // Database integrity
    printSection('DATABASE INTEGRITY');

    console.log('\nFOREIGN KEY CHECK:');
    const foreignKeyProblems = db.pragma('foreign_key_check');
    console.table(foreignKeyProblems);

    console.log('\nINTEGRITY CHECK:');
    console.table(db.pragma('integrity_check'));

    printSection('INSPECTION COMPLETE');

    console.log('This was a read-only inspection.');
    console.log('No database records or structures were changed.');

} catch (error) {
    console.error('\nINSPECTION FAILED:');
    console.error(error);
    process.exitCode = 1;
} finally {
    db.close();
}
