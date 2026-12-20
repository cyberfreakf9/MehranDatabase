
-- ============================================================
-- MEHRAN AUTOS
-- MIGRATION 011: ADMIN ACTIVITY AND AUDIT LOGS
-- ============================================================

-- 1. AUDIT LOGS
CREATE TABLE IF NOT EXISTS audit_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    actor_user_id INTEGER,

    actor_type TEXT NOT NULL CHECK (
        actor_type IN ('admin', 'staff', 'system')
    ),

    action TEXT NOT NULL CHECK (
        length(trim(action)) > 0
    ),

    module TEXT NOT NULL CHECK (
        length(trim(module)) > 0
    ),

    entity_type TEXT,
    entity_id INTEGER,

    target_user_id INTEGER,

    description TEXT CHECK (
        description IS NULL OR length(trim(description)) > 0
    ),

    severity TEXT NOT NULL DEFAULT 'normal' CHECK (
        severity IN ('low', 'normal', 'high', 'critical')
    ),

    ip_address TEXT,
    user_agent TEXT,
    request_id TEXT,

    metadata_json TEXT CHECK (
        metadata_json IS NULL OR json_valid(metadata_json)
    ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (target_user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CHECK (
        (entity_type IS NULL AND entity_id IS NULL)
        OR
        (
            entity_type IS NOT NULL
            AND length(trim(entity_type)) > 0
            AND entity_id IS NOT NULL
            AND entity_id > 0
        )
    ),

    CHECK (
        actor_type != 'system'
        OR actor_user_id IS NULL
    )
);

-- 2. AUDIT LOG CHANGES
CREATE TABLE IF NOT EXISTS audit_log_changes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    audit_log_id INTEGER NOT NULL,

    field_name TEXT NOT NULL CHECK (
        length(trim(field_name)) > 0
    ),

    old_value TEXT,
    new_value TEXT,

    value_type TEXT NOT NULL CHECK (
        value_type IN ('text', 'number', 'boolean', 'json', 'null')
    ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (audit_log_id)
        REFERENCES audit_logs(id)
        ON DELETE RESTRICT,

    CHECK (
        value_type != 'null'
        OR (old_value IS NULL OR new_value IS NULL)
    )
);

-- ============================================================
-- 3. INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_audit_logs_actor
ON audit_logs(actor_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_target_user
ON audit_logs(target_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_action
ON audit_logs(action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_module
ON audit_logs(module, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_entity
ON audit_logs(entity_type, entity_id);

CREATE INDEX IF NOT EXISTS idx_audit_logs_severity
ON audit_logs(severity, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created
ON audit_logs(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_audit_logs_request
ON audit_logs(request_id)
WHERE request_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_audit_log_changes_log
ON audit_log_changes(audit_log_id, id);

-- ============================================================
-- 4. IMMUTABLE AUDIT LOG TRIGGERS
-- ============================================================

CREATE TRIGGER IF NOT EXISTS prevent_audit_logs_update
BEFORE UPDATE ON audit_logs
BEGIN
    SELECT RAISE(
        ABORT,
        'Audit logs are immutable and cannot be updated'
    );
END;

CREATE TRIGGER IF NOT EXISTS prevent_audit_logs_delete
BEFORE DELETE ON audit_logs
BEGIN
    SELECT RAISE(
        ABORT,
        'Audit logs are immutable and cannot be deleted'
    );
END;

CREATE TRIGGER IF NOT EXISTS prevent_audit_log_changes_update
BEFORE UPDATE ON audit_log_changes
BEGIN
    SELECT RAISE(
        ABORT,
        'Audit log changes are immutable and cannot be updated'
    );
END;

CREATE TRIGGER IF NOT EXISTS prevent_audit_log_changes_delete
BEFORE DELETE ON audit_log_changes
BEGIN
    SELECT RAISE(
        ABORT,
        'Audit log changes are immutable and cannot be deleted'
    );
END;

-- ============================================================
-- END OF MIGRATION 011
-- ============================================================