
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');
const migrationPath = path.join(
  __dirname,
  'migrations',
  '019_product_questions_answers.sql'
);
const backupPath = path.join(
  __dirname,
  'mehranautos.before-migration-019.db'
);

const migrationVersion = '019_product_questions_answers';

async function applyMigration() {
  let db;

  try {
    if (!fs.existsSync(databasePath)) {
      throw new Error('Database file was not found.');
    }

    if (!fs.existsSync(migrationPath)) {
      throw new Error('Migration SQL file was not found.');
    }

    db = new Database(databasePath);
    db.pragma('foreign_keys = ON');

    const migrationExists = db.prepare(`
      SELECT version
      FROM schema_migrations
      WHERE version = ?
    `).get(migrationVersion);

    if (migrationExists) {
      console.log('Migration 019 is already applied.');
      return;
    }

    const existingTables = [
      'product_questions',
      'product_question_answers',
      'product_question_events',
      'product_question_helpful_votes'
    ];

    for (const table of existingTables) {
      const exists = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
      `).get(table);

      if (exists) {
        throw new Error(
          `Table ${table} already exists. Please inspect the database before proceeding.`
        );
      }
    }

    if (fs.existsSync(backupPath)) {
      throw new Error(
        'Migration backup already exists. Rename or inspect it before proceeding.'
      );
    }

    console.log('Creating database backup...');

    await db.backup(backupPath);

    console.log('BACKUP CREATED:');
    console.log(backupPath);

    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

    console.log('\nApplying Migration 019...');

    const apply = db.transaction(() => {
      db.exec(migrationSQL);

      db.prepare(`
        INSERT INTO schema_migrations (version)
        VALUES (?)
      `).run(migrationVersion);
    });

    apply();

    const tables = db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
      ORDER BY name
    `).all();

    const foreignKeyErrors = db.pragma('foreign_key_check');
    const integrity = db.pragma('integrity_check');

    console.log('\nMIGRATION 019: SUCCESS');
    console.log('TOTAL TABLES:', tables.length);

    console.log('\nNEW TABLES:');
    for (const table of existingTables) {
      console.log('PASS:', table);
    }

    console.log('\nFOREIGN KEY CHECK:');
    console.log(
      foreignKeyErrors.length === 0
        ? 'PASS: No foreign key errors'
        : foreignKeyErrors
    );

    console.log('\nDATABASE INTEGRITY:');
    console.log(
      integrity.length === 1 && integrity[0].integrity_check === 'ok'
        ? 'PASS: Database integrity is OK'
        : integrity
    );

    if (foreignKeyErrors.length > 0) {
      throw new Error('Foreign key check failed.');
    }

    if (
      integrity.length !== 1 ||
      integrity[0].integrity_check !== 'ok'
    ) {
      throw new Error('Database integrity check failed.');
    }
  } catch (error) {
    console.error('\nMIGRATION 019 FAILED:');
    console.error(error.message);
    process.exitCode = 1;
  } finally {
    if (db) {
      db.close();
    }
  }
}

applyMigration();
