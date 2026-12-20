
-- ============================================================
-- MIGRATION 019: PRODUCT QUESTIONS & ANSWERS
-- Mehran Autos
-- ============================================================

-- ------------------------------------------------------------
-- 1. PRODUCT QUESTIONS
-- ------------------------------------------------------------

CREATE TABLE product_questions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    product_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,

    question_text TEXT NOT NULL
        CHECK (length(trim(question_text)) > 0),

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'approved',
            'rejected',
            'archived'
        )),

    moderated_by INTEGER,
    moderated_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (customer_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (moderated_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- 2. PRODUCT QUESTION ANSWERS
-- ------------------------------------------------------------

CREATE TABLE product_question_answers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    question_id INTEGER NOT NULL,
    answered_by INTEGER NOT NULL,

    answer_text TEXT NOT NULL
        CHECK (length(trim(answer_text)) > 0),

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'approved',
            'rejected',
            'archived'
        )),

    moderated_by INTEGER,
    moderated_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,

    FOREIGN KEY (question_id)
        REFERENCES product_questions(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (answered_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (moderated_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    -- Required for the composite event foreign key.
    UNIQUE (id, question_id)
);

-- Only one active answer per question.
-- Rejected, archived, or soft-deleted answers may be retained
-- as historical records while a replacement answer is created.

CREATE UNIQUE INDEX idx_product_question_one_active_answer
ON product_question_answers(question_id)
WHERE deleted_at IS NULL
  AND status IN ('pending', 'approved');

-- ------------------------------------------------------------
-- 3. PRODUCT QUESTION EVENTS
-- ------------------------------------------------------------

CREATE TABLE product_question_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    question_id INTEGER NOT NULL,
    answer_id INTEGER,

    actor_user_id INTEGER,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'question_submitted',
            'question_edited',
            'question_approved',
            'question_rejected',
            'question_archived',
            'question_deleted',
            'answer_submitted',
            'answer_edited',
            'answer_approved',
            'answer_rejected',
            'answer_archived',
            'answer_deleted'
        )),

    old_status TEXT
        CHECK (
            old_status IS NULL
            OR old_status IN (
                'pending',
                'approved',
                'rejected',
                'archived'
            )
        ),

    new_status TEXT
        CHECK (
            new_status IS NULL
            OR new_status IN (
                'pending',
                'approved',
                'rejected',
                'archived'
            )
        ),

    event_details TEXT
        CHECK (
            event_details IS NULL
            OR json_valid(event_details)
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (question_id)
        REFERENCES product_questions(id)
        ON DELETE RESTRICT,

    -- Ensures an answer belongs to the same question
    -- recorded in this event.
    FOREIGN KEY (answer_id, question_id)
        REFERENCES product_question_answers(id, question_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- 4. PRODUCT QUESTION HELPFUL VOTES
-- ------------------------------------------------------------

CREATE TABLE product_question_helpful_votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    answer_id INTEGER NOT NULL,
    customer_id INTEGER NOT NULL,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (answer_id)
        REFERENCES product_question_answers(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (customer_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    -- One vote per customer per answer.
    UNIQUE (answer_id, customer_id)
);

-- ------------------------------------------------------------
-- 5. INDEXES
-- ------------------------------------------------------------

-- Questions

CREATE INDEX idx_product_questions_product
ON product_questions(product_id);

CREATE INDEX idx_product_questions_customer
ON product_questions(customer_id);

CREATE INDEX idx_product_questions_status
ON product_questions(status);

CREATE INDEX idx_product_questions_created
ON product_questions(created_at);

CREATE INDEX idx_product_questions_moderated_by
ON product_questions(moderated_by);

-- Answers

CREATE INDEX idx_product_question_answers_question
ON product_question_answers(question_id);

CREATE INDEX idx_product_question_answers_answered_by
ON product_question_answers(answered_by);

CREATE INDEX idx_product_question_answers_status
ON product_question_answers(status);

CREATE INDEX idx_product_question_answers_moderated_by
ON product_question_answers(moderated_by);

-- Events

CREATE INDEX idx_product_question_events_question
ON product_question_events(question_id);

CREATE INDEX idx_product_question_events_answer
ON product_question_events(answer_id);

CREATE INDEX idx_product_question_events_actor
ON product_question_events(actor_user_id);

CREATE INDEX idx_product_question_events_created
ON product_question_events(created_at);

-- Helpful votes

CREATE INDEX idx_product_question_helpful_votes_answer
ON product_question_helpful_votes(answer_id);

CREATE INDEX idx_product_question_helpful_votes_customer
ON product_question_helpful_votes(customer_id);

-- ============================================================
-- END OF MIGRATION 019
-- ============================================================
