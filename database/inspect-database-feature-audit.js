
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, 'mehranautos.db');
const db = new Database(dbPath, { readonly: true });

function section(title) {
    console.log('\n');
    console.log('='.repeat(90));
    console.log(title);
    console.log('='.repeat(90));
}

function getTables() {
    return db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all();
}

function getColumns(tableName) {
    return db.prepare(
        `PRAGMA table_info("${tableName}")`
    ).all();
}

function getForeignKeys(tableName) {
    return db.prepare(
        `PRAGMA foreign_key_list("${tableName}")`
    ).all();
}

function getIndexes(tableName) {
    return db.prepare(
        `PRAGMA index_list("${tableName}")`
    ).all();
}

function getIndexSQL(indexName) {
    return db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'index'
          AND name = ?
    `).get(indexName);
}

function getTriggers(tableName) {
    return db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
          AND tbl_name = ?
        ORDER BY name
    `).all(tableName);
}

try {
    section('MEHRAN AUTOS DATABASE FEATURE AUDIT');
    console.log('DATABASE:', dbPath);
    console.log('SQLITE VERSION:', db.prepare(
        'SELECT sqlite_version() AS version'
    ).get().version);

    // ------------------------------------------------
    // 1. MIGRATION HISTORY
    // ------------------------------------------------

    section('1. MIGRATION HISTORY');

    const migrations = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        ORDER BY applied_at, version
    `).all();

    console.log('TOTAL MIGRATIONS:', migrations.length);
    console.table(migrations);

    // ------------------------------------------------
    // 2. DATABASE SUMMARY
    // ------------------------------------------------

    section('2. DATABASE SUMMARY');

    const tables = getTables();

    const totalIndexes = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'index'
          AND name NOT LIKE 'sqlite_%'
    `).get().total;

    const totalTriggers = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'trigger'
    `).get().total;

    const totalViews = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'view'
    `).get().total;

    console.log({
        totalTables: tables.length,
        totalIndexes,
        totalTriggers,
        totalViews
    });

    // ------------------------------------------------
    // 3. TABLE LIST
    // ------------------------------------------------

    section('3. ALL DATABASE TABLES');

    for (const table of tables) {
        console.log(table.name);
    }

    // ------------------------------------------------
    // 4. TABLE COLUMNS
    // ------------------------------------------------

    section('4. ALL TABLE COLUMNS');

    for (const table of tables) {
        console.log(`\n--- TABLE: ${table.name} ---`);

        const columns = getColumns(table.name);

        console.table(
            columns.map(column => ({
                name: column.name,
                type: column.type,
                notnull: column.notnull,
                default: column.dflt_value,
                primaryKey: column.pk
            }))
        );
    }

    // ------------------------------------------------
    // 5. FOREIGN KEYS
    // ------------------------------------------------

    section('5. ALL FOREIGN KEY RELATIONSHIPS');

    for (const table of tables) {
        const foreignKeys = getForeignKeys(table.name);

        if (foreignKeys.length > 0) {
            console.log(`\n--- TABLE: ${table.name} ---`);
            console.table(foreignKeys);
        }
    }

    // ------------------------------------------------
    // 6. INDEXES
    // ------------------------------------------------

    section('6. ALL INDEXES');

    for (const table of tables) {
        const indexes = getIndexes(table.name);

        if (indexes.length > 0) {
            console.log(`\n--- TABLE: ${table.name} ---`);

            for (const index of indexes) {
                console.log({
                    name: index.name,
                    unique: index.unique,
                    origin: index.origin,
                    partial: index.partial
                });

                const definition = getIndexSQL(index.name);

                if (definition && definition.sql) {
                    console.log('SQL:', definition.sql);
                }
            }
        }
    }

    // ------------------------------------------------
    // 7. ALL TRIGGERS
    // ------------------------------------------------

    section('7. ALL DATABASE TRIGGERS');

    const allTriggers = db.prepare(`
        SELECT name, tbl_name, sql
        FROM sqlite_master
        WHERE type = 'trigger'
        ORDER BY tbl_name, name
    `).all();

    console.log('TOTAL TRIGGERS:', allTriggers.length);

    for (const trigger of allTriggers) {
        console.log(`\n--- ${trigger.name} ---`);
        console.log('TABLE:', trigger.tbl_name);
        console.log(trigger.sql);
    }

    // ------------------------------------------------
    // 8. VIEWS
    // ------------------------------------------------

    section('8. DATABASE VIEWS');

    const views = db.prepare(`
        SELECT name, sql
        FROM sqlite_master
        WHERE type = 'view'
        ORDER BY name
    `).all();

    if (views.length === 0) {
        console.log('No database views currently exist.');
    } else {
        for (const view of views) {
            console.log(`\n--- VIEW: ${view.name} ---`);
            console.log(view.sql);
        }
    }

    // ------------------------------------------------
    // 9. COMPLETE TABLE CREATION SQL
    // ------------------------------------------------

    section('9. COMPLETE TABLE DEFINITIONS');

    for (const table of tables) {
        console.log(`\n--- ${table.name} ---`);
        console.log(table.sql);
    }

    // ------------------------------------------------
    // 10. DATABASE INTEGRITY
    // ------------------------------------------------

    section('10. DATABASE INTEGRITY');

    const foreignKeyErrors = db.pragma('foreign_key_check');
    const integrity = db.pragma('integrity_check');

    console.log(
        'FOREIGN KEY VIOLATIONS:',
        foreignKeyErrors.length
    );

    if (foreignKeyErrors.length > 0) {
        console.table(foreignKeyErrors);
    }

    console.log('INTEGRITY CHECK:');
    console.table(integrity);

    // ------------------------------------------------
    // 11. FINAL SUMMARY
    // ------------------------------------------------

    section('11. AUDIT REPORT SUMMARY');

    console.log('Migration count:', migrations.length);
    console.log('Table count:', tables.length);
    console.log('Index count:', totalIndexes);
    console.log('Trigger count:', totalTriggers);
    console.log('View count:', totalViews);
    console.log('Foreign key violations:', foreignKeyErrors.length);
    console.log(
        'SQLite integrity:',
        integrity.length === 1 &&
        integrity[0].integrity_check === 'ok'
            ? 'OK'
            : 'CHECK REQUIRED'
    );

    console.log('\nDATABASE STRUCTURE INSPECTION COMPLETED.');

} catch (error) {
    console.error('\nDATABASE INSPECTION ERROR:');
    console.error(error);
    process.exitCode = 1;

} finally {
    db.close();
}
