
-- ============================================================
-- MIGRATION 021
-- PRODUCT COMPARISON AND RECENTLY VIEWED PRODUCTS
-- ============================================================

-- ------------------------------------------------------------
-- 1. PRODUCT COMPARISON LISTS
-- One active list per customer or guest.
-- A list belongs to either a customer or a guest, never both.
-- ------------------------------------------------------------

CREATE TABLE product_comparison_lists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER,

    session_token_hash TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CHECK (
        (user_id IS NOT NULL AND session_token_hash IS NULL)
        OR
        (user_id IS NULL AND session_token_hash IS NOT NULL)
    ),

    CHECK (
        session_token_hash IS NULL
        OR length(trim(session_token_hash)) > 0
    )
);

-- One active comparison list per customer.
CREATE UNIQUE INDEX idx_comparison_lists_active_user
ON product_comparison_lists(user_id)
WHERE user_id IS NOT NULL
AND deleted_at IS NULL;

-- One active comparison list per guest.
CREATE UNIQUE INDEX idx_comparison_lists_active_guest
ON product_comparison_lists(session_token_hash)
WHERE session_token_hash IS NOT NULL
AND deleted_at IS NULL;


-- ------------------------------------------------------------
-- 2. PRODUCT COMPARISON ITEMS
-- Maximum four products per list is enforced by the application.
-- A selected variant must belong to the selected product.
-- ------------------------------------------------------------

CREATE TABLE product_comparison_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    comparison_list_id INTEGER NOT NULL,

    product_id INTEGER NOT NULL,

    variant_id INTEGER,

    added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (comparison_list_id)
        REFERENCES product_comparison_lists(id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT,

    UNIQUE (comparison_list_id, product_id)
);

CREATE INDEX idx_comparison_items_product
ON product_comparison_items(product_id);

CREATE INDEX idx_comparison_items_list
ON product_comparison_items(comparison_list_id);


-- ------------------------------------------------------------
-- 3. RECENTLY VIEWED PRODUCTS
-- One record per product per customer or guest.
-- Revisiting updates last_viewed_at and increments view_count.
-- ------------------------------------------------------------

CREATE TABLE recently_viewed_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER,

    session_token_hash TEXT,

    product_id INTEGER NOT NULL,

    first_viewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    last_viewed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    view_count INTEGER NOT NULL DEFAULT 1
        CHECK (view_count > 0),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    CHECK (
        (user_id IS NOT NULL AND session_token_hash IS NULL)
        OR
        (user_id IS NULL AND session_token_hash IS NOT NULL)
    ),

    CHECK (
        session_token_hash IS NULL
        OR length(trim(session_token_hash)) > 0
    )
);

-- Prevent duplicate recently viewed products for customers.
CREATE UNIQUE INDEX idx_recently_viewed_user_product
ON recently_viewed_products(user_id, product_id)
WHERE user_id IS NOT NULL;

-- Prevent duplicate recently viewed products for guests.
CREATE UNIQUE INDEX idx_recently_viewed_guest_product
ON recently_viewed_products(session_token_hash, product_id)
WHERE session_token_hash IS NOT NULL;

-- Customer history ordered by most recent view.
CREATE INDEX idx_recently_viewed_user_date
ON recently_viewed_products(user_id, last_viewed_at DESC)
WHERE user_id IS NOT NULL;

-- Guest history ordered by most recent view.
CREATE INDEX idx_recently_viewed_guest_date
ON recently_viewed_products(session_token_hash, last_viewed_at DESC)
WHERE session_token_hash IS NOT NULL;

-- Product lookup.
CREATE INDEX idx_recently_viewed_product
ON recently_viewed_products(product_id);
