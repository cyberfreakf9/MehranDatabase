
-- ============================================================
-- Migration 015: Product Reviews and Ratings
-- ============================================================

-- 1. PRODUCT REVIEWS
CREATE TABLE product_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    product_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,

    rating INTEGER NOT NULL
        CHECK (rating BETWEEN 1 AND 5),

    title TEXT,
    review_text TEXT,

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN (
            'pending',
            'approved',
            'rejected',
            'hidden'
        )),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    approved_at TEXT,
    approved_by INTEGER,

    deleted_at TEXT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (approved_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    UNIQUE (product_id, user_id),

    CHECK (
        status != 'approved'
        OR (
            approved_at IS NOT NULL
            AND approved_by IS NOT NULL
        )
    )
);

CREATE INDEX idx_product_reviews_product_status
ON product_reviews(product_id, status, deleted_at);

CREATE INDEX idx_product_reviews_user
ON product_reviews(user_id);

CREATE INDEX idx_product_reviews_created
ON product_reviews(created_at);


-- 2. REVIEW IMAGES
CREATE TABLE review_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    review_id INTEGER NOT NULL,

    image_path TEXT NOT NULL UNIQUE,
    original_filename TEXT,

    mime_type TEXT NOT NULL
        CHECK (mime_type IN (
            'image/jpeg',
            'image/png',
            'image/webp'
        )),

    file_size_bytes INTEGER NOT NULL
        CHECK (file_size_bytes > 0),

    sort_order INTEGER NOT NULL DEFAULT 0
        CHECK (sort_order >= 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (review_id)
        REFERENCES product_reviews(id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_review_images_review
ON review_images(review_id, sort_order);


-- 3. REVIEW HELPFUL VOTES
CREATE TABLE review_helpful_votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    review_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (review_id)
        REFERENCES product_reviews(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    UNIQUE (review_id, user_id)
);

CREATE INDEX idx_review_helpful_votes_user
ON review_helpful_votes(user_id);


-- Prevent customers from voting on their own reviews.
CREATE TRIGGER prevent_review_self_vote
BEFORE INSERT ON review_helpful_votes
FOR EACH ROW
WHEN EXISTS (
    SELECT 1
    FROM product_reviews
    WHERE id = NEW.review_id
      AND user_id = NEW.user_id
)
BEGIN
    SELECT RAISE(ABORT, 'Customers cannot vote on their own reviews');
END;


-- Only approved, non-deleted reviews can receive helpful votes.
CREATE TRIGGER prevent_vote_on_unpublished_review
BEFORE INSERT ON review_helpful_votes
FOR EACH ROW
WHEN NOT EXISTS (
    SELECT 1
    FROM product_reviews
    WHERE id = NEW.review_id
      AND status = 'approved'
      AND deleted_at IS NULL
)
BEGIN
    SELECT RAISE(ABORT, 'Votes are allowed only on published reviews');
END;


-- 4. REVIEW EVENTS
CREATE TABLE review_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    review_id INTEGER NOT NULL,
    actor_user_id INTEGER,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'review_submitted',
            'review_edited',
            'review_approved',
            'review_rejected',
            'review_hidden',
            'review_restored',
            'review_deleted'
        )),

    previous_status TEXT
        CHECK (
            previous_status IS NULL
            OR previous_status IN (
                'pending',
                'approved',
                'rejected',
                'hidden'
            )
        ),

    new_status TEXT
        CHECK (
            new_status IS NULL
            OR new_status IN (
                'pending',
                'approved',
                'rejected',
                'hidden'
            )
        ),

    note TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (review_id)
        REFERENCES product_reviews(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_review_events_review
ON review_events(review_id, created_at);


-- Review events are append-only.
CREATE TRIGGER prevent_review_events_update
BEFORE UPDATE ON review_events
BEGIN
    SELECT RAISE(ABORT, 'Review events cannot be updated');
END;

CREATE TRIGGER prevent_review_events_delete
BEFORE DELETE ON review_events
BEGIN
    SELECT RAISE(ABORT, 'Review events cannot be deleted');
END;


-- ============================================================
-- END MIGRATION 015
-- ============================================================
