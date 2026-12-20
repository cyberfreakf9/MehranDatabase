
-- ============================================================
-- MIGRATION 014: CUSTOMER SAVED VEHICLES
-- ============================================================

CREATE TABLE user_saved_vehicles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER NOT NULL,
    variant_id INTEGER NOT NULL,

    vehicle_year INTEGER,

    nickname TEXT,
    registration_number TEXT,
    is_default INTEGER NOT NULL DEFAULT 0,
    notes TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_user_saved_vehicles_user
        FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT fk_user_saved_vehicles_variant
        FOREIGN KEY (variant_id)
        REFERENCES vehicle_variants(id)
        ON UPDATE CASCADE
        ON DELETE RESTRICT,

    CONSTRAINT chk_user_saved_vehicles_year
        CHECK (
            vehicle_year IS NULL
            OR vehicle_year BETWEEN 1886 AND 2200
        ),

    CONSTRAINT chk_user_saved_vehicles_is_default
        CHECK (is_default IN (0, 1)),

    CONSTRAINT chk_user_saved_vehicles_nickname
        CHECK (
            nickname IS NULL
            OR length(trim(nickname)) > 0
        ),

    CONSTRAINT chk_user_saved_vehicles_registration
        CHECK (
            registration_number IS NULL
            OR length(trim(registration_number)) > 0
        )
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX idx_user_saved_vehicles_user_id
ON user_saved_vehicles(user_id);

CREATE INDEX idx_user_saved_vehicles_variant_id
ON user_saved_vehicles(variant_id);

-- Only one default vehicle per customer.
CREATE UNIQUE INDEX uq_user_saved_vehicles_one_default
ON user_saved_vehicles(user_id)
WHERE is_default = 1;

-- Allows multiple vehicles with the same variant.
CREATE INDEX idx_user_saved_vehicles_user_variant
ON user_saved_vehicles(user_id, variant_id);

-- ============================================================
-- END MIGRATION 014
-- ============================================================
