
-- ============================================================
-- MIGRATION 016: DISCOUNTS AND COUPONS
-- Mehran Autos
-- ============================================================

-- ------------------------------------------------------------
-- 1. COUPONS
-- ------------------------------------------------------------

CREATE TABLE coupons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    code TEXT NOT NULL COLLATE NOCASE,
    description TEXT,

    -- Percentage: whole number from 1 to 100.
    -- Fixed: amount in paisa.
    discount_type TEXT NOT NULL
        CHECK (discount_type IN ('percentage', 'fixed')),

    discount_value INTEGER NOT NULL
        CHECK (discount_value > 0),

    -- Optional maximum discount, in paisa.
    -- Only applicable to percentage coupons.
    max_discount_paisa INTEGER,

    -- Minimum eligible merchandise subtotal, in paisa.
    minimum_order_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (minimum_order_paisa >= 0),

    -- NULL means unlimited usage.
    usage_limit INTEGER
        CHECK (usage_limit IS NULL OR usage_limit > 0),

    -- NULL means unlimited usage per customer.
    usage_limit_per_customer INTEGER
        CHECK (
            usage_limit_per_customer IS NULL
            OR usage_limit_per_customer > 0
        ),

    starts_at TEXT NOT NULL,
    expires_at TEXT,

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (
            status IN ('draft', 'active', 'inactive', 'archived')
        ),

    created_by INTEGER,
    updated_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    CHECK (
        (discount_type = 'percentage' AND discount_value <= 100)
        OR discount_type = 'fixed'
    ),

    CHECK (
        max_discount_paisa IS NULL
        OR max_discount_paisa > 0
    ),

    CHECK (
        discount_type = 'percentage'
        OR max_discount_paisa IS NULL
    ),

    CHECK (
        expires_at IS NULL
        OR expires_at > starts_at
    ),

    CHECK (length(trim(code)) > 0)
);

-- Coupon codes must be unique regardless of letter case.
CREATE UNIQUE INDEX uq_coupons_code
ON coupons(code COLLATE NOCASE);

CREATE INDEX idx_coupons_status_dates
ON coupons(status, starts_at, expires_at);

CREATE INDEX idx_coupons_deleted
ON coupons(deleted_at);


-- ------------------------------------------------------------
-- 2. COUPON USAGE
-- ------------------------------------------------------------

CREATE TABLE coupon_usage (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    coupon_id INTEGER NOT NULL,

    -- UNIQUE ensures one coupon per order.
    order_id INTEGER NOT NULL UNIQUE,

    user_id INTEGER NOT NULL,

    -- Actual coupon discount applied, in paisa.
    discount_paisa INTEGER NOT NULL
        CHECK (discount_paisa > 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (coupon_id)
        REFERENCES coupons(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_coupon_usage_coupon
ON coupon_usage(coupon_id);

CREATE INDEX idx_coupon_usage_user
ON coupon_usage(user_id);


-- ------------------------------------------------------------
-- 3. IMMUTABLE COUPON USAGE HISTORY
-- ------------------------------------------------------------

CREATE TRIGGER prevent_coupon_usage_update
BEFORE UPDATE ON coupon_usage
BEGIN
    SELECT RAISE(
        ABORT,
        'Coupon usage history cannot be updated'
    );
END;

CREATE TRIGGER prevent_coupon_usage_delete
BEFORE DELETE ON coupon_usage
BEGIN
    SELECT RAISE(
        ABORT,
        'Coupon usage history cannot be deleted'
    );
END;
