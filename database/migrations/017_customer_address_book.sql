
-- ============================================================
-- Migration 017: Customer Address Book
-- ============================================================

CREATE TABLE user_addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER NOT NULL,

    label TEXT NOT NULL
        CHECK (length(trim(label)) > 0),

    full_name TEXT NOT NULL
        CHECK (length(trim(full_name)) > 0),

    phone TEXT NOT NULL
        CHECK (length(trim(phone)) > 0),

    address_line_1 TEXT NOT NULL
        CHECK (length(trim(address_line_1)) > 0),

    address_line_2 TEXT,

    landmark TEXT,

    city TEXT NOT NULL
        CHECK (length(trim(city)) > 0),

    state TEXT,

    postal_code TEXT,

    country TEXT NOT NULL DEFAULT 'Pakistan'
        CHECK (length(trim(country)) > 0),

    is_default INTEGER NOT NULL DEFAULT 0
        CHECK (is_default IN (0, 1)),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    deleted_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT
);

-- Only one active default address per customer.
CREATE UNIQUE INDEX uq_user_addresses_one_default
ON user_addresses(user_id)
WHERE is_default = 1
  AND deleted_at IS NULL;

-- Customer address lookup.
CREATE INDEX idx_user_addresses_user
ON user_addresses(user_id);

-- Active addresses lookup.
CREATE INDEX idx_user_addresses_active
ON user_addresses(user_id, deleted_at);

-- ============================================================
-- End Migration 017
-- ============================================================
