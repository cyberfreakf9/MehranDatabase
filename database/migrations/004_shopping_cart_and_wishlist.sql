
-- ============================================================
-- Migration 004: Shopping Cart and Wishlist
-- Mehran Autos
-- ============================================================

-- Support reliable product/variant relationship checks.
CREATE UNIQUE INDEX IF NOT EXISTS idx_product_variants_id_product
ON product_variants(id, product_id);

-- ============================================================
-- 1. Shopping Carts
-- ============================================================

CREATE TABLE IF NOT EXISTS shopping_carts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER,

    session_token_hash TEXT UNIQUE,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'converted', 'abandoned')),

    expires_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CHECK (
        (user_id IS NOT NULL AND session_token_hash IS NULL)
        OR
        (user_id IS NULL AND session_token_hash IS NOT NULL)
    )
);

-- Only one active cart per registered customer.
CREATE UNIQUE INDEX IF NOT EXISTS idx_shopping_carts_active_user
ON shopping_carts(user_id)
WHERE user_id IS NOT NULL AND status = 'active';

CREATE INDEX IF NOT EXISTS idx_shopping_carts_status
ON shopping_carts(status);

CREATE INDEX IF NOT EXISTS idx_shopping_carts_expiry
ON shopping_carts(expires_at);


-- ============================================================
-- 2. Shopping Cart Items
-- ============================================================

CREATE TABLE IF NOT EXISTS shopping_cart_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    cart_id INTEGER NOT NULL,

    product_id INTEGER NOT NULL,

    variant_id INTEGER,

    quantity INTEGER NOT NULL DEFAULT 1
        CHECK (quantity > 0),

    added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (cart_id)
        REFERENCES shopping_carts(id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT
);

-- Prevent duplicate product/variant combinations in one cart.
CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_unique_product
ON shopping_cart_items(
    cart_id,
    product_id,
    COALESCE(variant_id, 0)
);

CREATE INDEX IF NOT EXISTS idx_cart_items_cart
ON shopping_cart_items(cart_id);

CREATE INDEX IF NOT EXISTS idx_cart_items_product
ON shopping_cart_items(product_id);


-- ============================================================
-- 3. Wishlists
-- ============================================================

CREATE TABLE IF NOT EXISTS wishlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER NOT NULL,

    name TEXT NOT NULL DEFAULT 'My Wishlist'
        CHECK (length(trim(name)) > 0),

    is_default INTEGER NOT NULL DEFAULT 0
        CHECK (is_default IN (0, 1)),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    UNIQUE (user_id, name)
);

-- Each customer can have only one default wishlist.
CREATE UNIQUE INDEX IF NOT EXISTS idx_wishlists_one_default
ON wishlists(user_id)
WHERE is_default = 1;

CREATE INDEX IF NOT EXISTS idx_wishlists_user
ON wishlists(user_id);


-- ============================================================
-- 4. Wishlist Items
-- ============================================================

CREATE TABLE IF NOT EXISTS wishlist_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    wishlist_id INTEGER NOT NULL,

    product_id INTEGER NOT NULL,

    variant_id INTEGER,

    added_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (wishlist_id)
        REFERENCES wishlists(id)
        ON DELETE CASCADE,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT
);

-- Prevent duplicate product/variant combinations in one wishlist.
CREATE UNIQUE INDEX IF NOT EXISTS idx_wishlist_items_unique_product
ON wishlist_items(
    wishlist_id,
    product_id,
    COALESCE(variant_id, 0)
);

CREATE INDEX IF NOT EXISTS idx_wishlist_items_wishlist
ON wishlist_items(wishlist_id);

CREATE INDEX IF NOT EXISTS idx_wishlist_items_product
ON wishlist_items(product_id);


-- ============================================================
-- End of Migration 004
-- ============================================================
