
-- ============================================================
-- Migration 012: Store Settings and Configuration
-- Mehran Autos
-- ============================================================

CREATE TABLE store_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    setting_key TEXT NOT NULL UNIQUE
        CHECK (length(trim(setting_key)) > 0),

    setting_value TEXT NOT NULL
        CHECK (json_valid(setting_value)),

    value_type TEXT NOT NULL
        CHECK (
            value_type IN ('string', 'number', 'boolean', 'json')
        ),

    setting_group TEXT NOT NULL
        CHECK (length(trim(setting_group)) > 0),

    description TEXT,

    is_public INTEGER NOT NULL DEFAULT 0
        CHECK (is_public IN (0, 1)),

    updated_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_store_settings_updated_by
        FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CONSTRAINT chk_store_settings_value_type
        CHECK (
            (value_type = 'string'
                AND json_type(setting_value) = 'text')
            OR
            (value_type = 'number'
                AND json_type(setting_value) IN ('integer', 'real'))
            OR
            (value_type = 'boolean'
                AND json_type(setting_value) IN ('true', 'false'))
            OR
            (value_type = 'json'
                AND json_type(setting_value) IN ('object', 'array'))
        )
);

-- ============================================================
-- INDEXES
-- ============================================================

CREATE INDEX idx_store_settings_group
    ON store_settings(setting_group);

CREATE INDEX idx_store_settings_public
    ON store_settings(is_public);

-- ============================================================
-- END OF MIGRATION 012
-- ============================================================
