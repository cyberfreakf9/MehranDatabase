
const Database = require('better-sqlite3');
const path = require('path');

const databasePath = path.join(__dirname, 'mehranautos.db');
const db = new Database(databasePath, { readonly: true });

let passed = 0;
let failed = 0;

function test(description, condition) {
  if (condition) {
    console.log(`PASS: ${description}`);
    passed++;
  } else {
    console.log(`FAIL: ${description}`);
    failed++;
  }
}

function getTable(name) {
  return db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table' AND name = ?
  `).get(name);
}

function getColumns(table) {
  return db.pragma(`table_info("${table}")`).map(column => column.name);
}

function getIndexes(table) {
  return db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'index' AND tbl_name = ?
    ORDER BY name
  `).all(table).map(index => index.name);
}

try {
  console.log('\n====================================');
  console.log('MIGRATION 019 DATABASE VERIFICATION');
  console.log('====================================\n');

  const expectedTables = [
    'product_questions',
    'product_question_answers',
    'product_question_events',
    'product_question_helpful_votes'
  ];

  console.log('1. TABLE VERIFICATION\n');

  for (const table of expectedTables) {
    test(`Table ${table} exists`, Boolean(getTable(table)));
  }

  console.log('\n2. COLUMN VERIFICATION\n');

  const expectedColumns = {
    product_questions: [
      'id',
      'product_id',
      'customer_id',
      'question_text',
      'status',
      'moderated_by',
      'moderated_at',
      'created_at',
      'updated_at',
      'deleted_at'
    ],
    product_question_answers: [
      'id',
      'question_id',
      'answered_by',
      'answer_text',
      'status',
      'moderated_by',
      'moderated_at',
      'created_at',
      'updated_at',
      'deleted_at'
    ],
    product_question_events: [
      'id',
      'question_id',
      'answer_id',
      'actor_user_id',
      'event_type',
      'old_status',
      'new_status',
      'event_details',
      'created_at'
    ],
    product_question_helpful_votes: [
      'id',
      'answer_id',
      'customer_id',
      'created_at'
    ]
  };

  for (const [table, requiredColumns] of Object.entries(expectedColumns)) {
    if (!getTable(table)) {
      test(`${table} has expected columns`, false);
      continue;
    }

    const actualColumns = getColumns(table);
    const missingColumns = requiredColumns.filter(
      column => !actualColumns.includes(column)
    );

    test(
      `${table} has all ${requiredColumns.length} expected columns`,
      missingColumns.length === 0
    );

    if (missingColumns.length > 0) {
      console.log('  Missing columns:', missingColumns.join(', '));
    }
  }

  console.log('\n3. INDEX VERIFICATION\n');

  const expectedIndexes = [
    'idx_product_questions_product',
    'idx_product_questions_customer',
    'idx_product_questions_status',
    'idx_product_questions_created',
    'idx_product_questions_moderated_by',
    'idx_product_question_answers_question',
    'idx_product_question_answers_answered_by',
    'idx_product_question_answers_status',
    'idx_product_question_answers_moderated_by',
    'idx_product_question_one_active_answer',
    'idx_product_question_events_question',
    'idx_product_question_events_answer',
    'idx_product_question_events_actor',
    'idx_product_question_events_created',
    'idx_product_question_helpful_votes_answer',
    'idx_product_question_helpful_votes_customer'
  ];

  const actualIndexes = new Set(
    db.prepare(`
      SELECT name
      FROM sqlite_master
      WHERE type = 'index'
    `).all().map(index => index.name)
  );

  for (const index of expectedIndexes) {
    test(`Index ${index} exists`, actualIndexes.has(index));
  }

  console.log('\n4. UNIQUE CONSTRAINT VERIFICATION\n');

  const answerIndexes = db.pragma(
    'index_list("product_question_answers")'
  );

  const activeAnswerIndex = answerIndexes.find(
    index => index.name === 'idx_product_question_one_active_answer'
  );

  test(
    'Only one active pending/approved answer per question is enforced',
    Boolean(activeAnswerIndex && activeAnswerIndex.unique === 1)
  );

  const voteIndexes = db.pragma(
    'index_list("product_question_helpful_votes")'
  );

  const voteUniqueIndex = voteIndexes.some(index => {
    if (index.unique !== 1) return false;

    const columns = db.pragma(
      `index_info("${index.name}")`
    ).map(column => column.name);

    return (
      columns.includes('answer_id') &&
      columns.includes('customer_id')
    );
  });

  test(
    'Duplicate helpful votes are prevented by a unique index',
    voteUniqueIndex
  );

  console.log('\n5. FOREIGN KEY VERIFICATION\n');

  for (const table of expectedTables) {
    if (!getTable(table)) continue;

    const foreignKeys = db.pragma(`foreign_key_list("${table}")`);

    test(
      `${table} has foreign key relationships`,
      foreignKeys.length > 0
    );
  }

  const foreignKeyErrors = db.pragma('foreign_key_check');

  test(
    'Database has no foreign key violations',
    foreignKeyErrors.length === 0
  );

  console.log('\n6. MIGRATION HISTORY\n');

  const migration = db.prepare(`
    SELECT version, applied_at
    FROM schema_migrations
    WHERE version = ?
  `).get('019_product_questions_answers');

  test('Migration 019 is recorded in schema_migrations', Boolean(migration));

  if (migration) {
    console.log('  Version:', migration.version);
    console.log('  Applied at:', migration.applied_at);
  }

  console.log('\n7. DATABASE INTEGRITY\n');

  const integrity = db.pragma('integrity_check');

  test(
    'SQLite integrity check returns OK',
    integrity.length === 1 &&
    integrity[0].integrity_check === 'ok'
  );

  const tableCount = db.prepare(`
    SELECT COUNT(*) AS total
    FROM sqlite_master
    WHERE type = 'table'
      AND name NOT LIKE 'sqlite_%'
  `).get().total;

  console.log('\nTOTAL DATABASE TABLES:', tableCount);

  console.log('\n====================================');
  console.log('MIGRATION 019 VERIFICATION SUMMARY');
  console.log('====================================');
  console.log('PASSED:', passed);
  console.log('FAILED:', failed);
  console.log('TOTAL: ', passed + failed);

  if (failed === 0) {
    console.log('\nMIGRATION 019 VERIFICATION: SUCCESS');
  } else {
    console.log('\nMIGRATION 019 VERIFICATION: FAILED');
    process.exitCode = 1;
  }

} catch (error) {
  console.error('\nVERIFICATION ERROR:');
  console.error(error);
  process.exitCode = 1;
} finally {
  db.close();
}
