
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const db = new Database(':memory:');

db.pragma('foreign_keys = ON');

let passed = 0;
let failed = 0;

function test(name, callback) {
    try {
        callback();
        console.log(`PASS: ${name}`);
        passed++;
    } catch (error) {
        console.log(`FAIL: ${name}`);
        console.log(`      ${error.message}`);
        failed++;
    }
}

function expectError(callback) {
    let thrown = false;

    try {
        callback();
    } catch {
        thrown = true;
    }

    if (!thrown) {
        throw new Error('Expected an error, but none was thrown.');
    }
}

// ============================================================
// 1. CREATE MINIMAL PARENT TABLES
// ============================================================

db.exec(`
    CREATE TABLE users (
        id INTEGER PRIMARY KEY
    );

    CREATE TABLE products (
        id INTEGER PRIMARY KEY
    );

    INSERT INTO users (id) VALUES
        (1), (2), (3), (4);

    INSERT INTO products (id) VALUES
        (1), (2);
`);

console.log('\nMIGRATION 019 TESTS');
console.log('====================\n');

// ============================================================
// 2. EXECUTE MIGRATION SQL
// ============================================================

const migrationPath = path.join(
    __dirname,
    'migrations',
    '019_product_questions_answers.sql'
);

const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

test('Migration 019 SQL executes successfully', () => {
    db.exec(migrationSQL);
});

const migrationTable = db.prepare(`
    SELECT name
    FROM sqlite_master
    WHERE type = 'table'
      AND name = 'product_questions'
`).get();

if (!migrationTable) {
    console.log('\nMigration tables were not created. Tests stopped.');
    db.close();
    process.exit(1);
}

// ============================================================
// 3. TABLE EXISTENCE
// ============================================================

const expectedTables = [
    'product_questions',
    'product_question_answers',
    'product_question_events',
    'product_question_helpful_votes'
];

for (const table of expectedTables) {
    test(`Table ${table} exists`, () => {
        const result = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name = ?
        `).get(table);

        if (!result) {
            throw new Error(`Missing table: ${table}`);
        }
    });
}

// ============================================================
// 4. INSERT TEST QUESTION
// ============================================================

let questionId;

test('Valid customer question accepted', () => {
    const result = db.prepare(`
        INSERT INTO product_questions (
            product_id,
            customer_id,
            question_text
        )
        VALUES (?, ?, ?)
    `).run(
        1,
        1,
        'Is this part compatible with Suzuki Mehran?'
    );

    questionId = Number(result.lastInsertRowid);
});

test('New question defaults to pending', () => {
    const question = db.prepare(`
        SELECT status
        FROM product_questions
        WHERE id = ?
    `).get(questionId);

    if (question.status !== 'pending') {
        throw new Error('Question did not default to pending.');
    }
});

test('Empty question rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_questions (
                product_id,
                customer_id,
                question_text
            )
            VALUES (1, 1, '')
        `).run();
    });
});

test('Whitespace-only question rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_questions (
                product_id,
                customer_id,
                question_text
            )
            VALUES (1, 1, '   ')
        `).run();
    });
});

test('Invalid question status rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_questions (
                product_id,
                customer_id,
                question_text,
                status
            )
            VALUES (1, 1, 'Test question', 'invalid')
        `).run();
    });
});

test('Question with nonexistent product rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_questions (
                product_id,
                customer_id,
                question_text
            )
            VALUES (999, 1, 'Test question')
        `).run();
    });
});

test('Question with nonexistent customer rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_questions (
                product_id,
                customer_id,
                question_text
            )
            VALUES (1, 999, 'Test question')
        `).run();
    });
});

// ============================================================
// 5. QUESTION ANSWERS
// ============================================================

let answerId;

test('Valid official answer accepted', () => {
    const result = db.prepare(`
        INSERT INTO product_question_answers (
            question_id,
            answered_by,
            answer_text
        )
        VALUES (?, ?, ?)
    `).run(
        questionId,
        2,
        'Yes, this part is compatible.'
    );

    answerId = Number(result.lastInsertRowid);
});

test('New answer defaults to pending', () => {
    const answer = db.prepare(`
        SELECT status
        FROM product_question_answers
        WHERE id = ?
    `).get(answerId);

    if (answer.status !== 'pending') {
        throw new Error('Answer did not default to pending.');
    }
});

test('Empty answer rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_answers (
                question_id,
                answered_by,
                answer_text
            )
            VALUES (?, 2, '')
        `).run(questionId);
    });
});

test('Whitespace-only answer rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_answers (
                question_id,
                answered_by,
                answer_text
            )
            VALUES (?, 2, '   ')
        `).run(questionId);
    });
});

test('Invalid answer status rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_answers (
                question_id,
                answered_by,
                answer_text,
                status
            )
            VALUES (?, 2, 'Test answer', 'invalid')
        `).run(questionId);
    });
});

test('Answer with nonexistent question rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_answers (
                question_id,
                answered_by,
                answer_text
            )
            VALUES (999, 2, 'Test answer')
        `).run();
    });
});

test('Answer with nonexistent staff user rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_answers (
                question_id,
                answered_by,
                answer_text
            )
            VALUES (?, 999, 'Test answer')
        `).run(questionId);
    });
});

test('Second active answer for same question rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_answers (
                question_id,
                answered_by,
                answer_text
            )
            VALUES (?, 3, 'Another active answer')
        `).run(questionId);
    });
});

test('Rejected answer can be retained as history', () => {
    // Reject the original answer.
    db.prepare(`
        UPDATE product_question_answers
        SET status = 'rejected'
        WHERE id = ?
    `).run(answerId);

    // Create a replacement answer.
    const result = db.prepare(`
        INSERT INTO product_question_answers (
            question_id,
            answered_by,
            answer_text,
            status
        )
        VALUES (?, 3, 'Replacement answer', 'pending')
    `).run(questionId);

    const replacementId = Number(result.lastInsertRowid);

    if (!replacementId) {
        throw new Error('Replacement answer was not created.');
    }

    // Reject the replacement before restoring the original.
    db.prepare(`
        UPDATE product_question_answers
        SET status = 'rejected'
        WHERE id = ?
    `).run(replacementId);

    // Restore the original answer.
    db.prepare(`
        UPDATE product_question_answers
        SET status = 'pending'
        WHERE id = ?
    `).run(answerId);

    const original = db.prepare(`
        SELECT status
        FROM product_question_answers
        WHERE id = ?
    `).get(answerId);

    const replacement = db.prepare(`
        SELECT status
        FROM product_question_answers
        WHERE id = ?
    `).get(replacementId);

    if (
        original.status !== 'pending' ||
        replacement.status !== 'rejected'
    ) {
        throw new Error('Answer history was not preserved correctly.');
    }
});

// ============================================================
// 6. QUESTION EVENTS
// ============================================================

test('Valid question event accepted', () => {
    db.prepare(`
        INSERT INTO product_question_events (
            question_id,
            actor_user_id,
            event_type,
            old_status,
            new_status,
            event_details
        )
        VALUES (
            ?, 2, 'question_approved',
            'pending', 'approved',
            '{"note":"Approved"}'
        )
    `).run(questionId);
});

test('Valid answer event accepted', () => {
    db.prepare(`
        INSERT INTO product_question_events (
            question_id,
            answer_id,
            actor_user_id,
            event_type
        )
        VALUES (?, ?, 2, 'answer_submitted')
    `).run(questionId, answerId);
});

test('Invalid event type rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_events (
                question_id,
                event_type
            )
            VALUES (?, 'invalid_event')
        `).run(questionId);
    });
});

test('Invalid event status rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_events (
                question_id,
                event_type,
                new_status
            )
            VALUES (?, 'question_edited', 'invalid')
        `).run(questionId);
    });
});

test('Invalid JSON event details rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_events (
                question_id,
                event_type,
                event_details
            )
            VALUES (?, 'question_edited', 'not-json')
        `).run(questionId);
    });
});

test('Event referencing answer from another question rejected', () => {
    const otherQuestion = db.prepare(`
        INSERT INTO product_questions (
            product_id,
            customer_id,
            question_text
        )
        VALUES (2, 1, 'Second question')
    `).run();

    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_events (
                question_id,
                answer_id,
                event_type
            )
            VALUES (?, ?, 'answer_submitted')
        `).run(
            Number(otherQuestion.lastInsertRowid),
            answerId
        );
    });
});

test('Event with nonexistent actor rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_events (
                question_id,
                actor_user_id,
                event_type
            )
            VALUES (?, 999, 'question_edited')
        `).run(questionId);
    });
});

// ============================================================
// 7. HELPFUL VOTES
// ============================================================

test('Valid helpful vote accepted', () => {
    db.prepare(`
        INSERT INTO product_question_helpful_votes (
            answer_id,
            customer_id
        )
        VALUES (?, 1)
    `).run(answerId);
});

test('Duplicate helpful vote rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_helpful_votes (
                answer_id,
                customer_id
            )
            VALUES (?, 1)
        `).run(answerId);
    });
});

test('Different customer can vote on same answer', () => {
    db.prepare(`
        INSERT INTO product_question_helpful_votes (
            answer_id,
            customer_id
        )
        VALUES (?, 3)
    `).run(answerId);
});

test('Vote with nonexistent answer rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_helpful_votes (
                answer_id,
                customer_id
            )
            VALUES (999, 1)
        `).run();
    });
});

test('Vote with nonexistent customer rejected', () => {
    expectError(() => {
        db.prepare(`
            INSERT INTO product_question_helpful_votes (
                answer_id,
                customer_id
            )
            VALUES (?, 999)
        `).run(answerId);
    });
});

// ============================================================
// 8. INDEX VERIFICATION
// ============================================================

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

for (const indexName of expectedIndexes) {
    test(`Index ${indexName} exists`, () => {
        const result = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'index'
              AND name = ?
        `).get(indexName);

        if (!result) {
            throw new Error(`Missing index: ${indexName}`);
        }
    });
}

// ============================================================
// 9. FOREIGN KEY AND DATABASE INTEGRITY
// ============================================================

test('Foreign key check passes', () => {
    const violations = db.pragma('foreign_key_check');

    if (violations.length > 0) {
        throw new Error(JSON.stringify(violations));
    }
});

test('SQLite integrity check passes', () => {
    const result = db.pragma('integrity_check');

    if (result[0].integrity_check !== 'ok') {
        throw new Error(JSON.stringify(result));
    }
});

// ============================================================
// 10. SUMMARY
// ============================================================

console.log('\n====================');
console.log('MIGRATION 019 TEST SUMMARY');
console.log('====================');

console.log(`PASSED: ${passed}`);
console.log(`FAILED: ${failed}`);
console.log(`TOTAL:  ${passed + failed}`);

if (failed === 0) {
    console.log('\nMIGRATION 019 TESTS: SUCCESS');
} else {
    console.log('\nMIGRATION 019 TESTS: FAILED');
}

db.close();

if (failed > 0) {
    process.exit(1);
}
