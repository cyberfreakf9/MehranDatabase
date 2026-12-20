
-- ============================================================
-- MEHRAN AUTOS
-- MIGRATION 010: NOTIFICATIONS MANAGEMENT
-- ============================================================

-- 1. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER NOT NULL,

    notification_type TEXT NOT NULL CHECK (
        notification_type IN (
            'order_created',
            'order_confirmed',
            'order_processing',
            'order_shipped',
            'order_delivered',
            'order_cancelled',
            'payment_received',
            'payment_failed',
            'refund_processed',
            'shipment_update',
            'return_requested',
            'return_approved',
            'return_rejected',
            'return_completed',
            'support_ticket_created',
            'support_reply',
            'support_ticket_updated',
            'account_update',
            'system_announcement',
            'admin_alert',
            'staff_assignment'
        )
    ),

    title TEXT NOT NULL CHECK (length(trim(title)) > 0),
    message TEXT NOT NULL CHECK (length(trim(message)) > 0),

    action_url TEXT,

    related_entity_type TEXT,
    related_entity_id INTEGER,

    priority TEXT NOT NULL DEFAULT 'normal' CHECK (
        priority IN ('low', 'normal', 'high', 'urgent')
    ),

    is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
    read_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TEXT,
    expires_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CHECK (
        (related_entity_type IS NULL AND related_entity_id IS NULL)
        OR
        (
            related_entity_type IS NOT NULL
            AND length(trim(related_entity_type)) > 0
            AND related_entity_id IS NOT NULL
            AND related_entity_id > 0
        )
    ),

    CHECK (
        (is_read = 0 AND read_at IS NULL)
        OR
        (is_read = 1 AND read_at IS NOT NULL)
    ),

    CHECK (
        archived_at IS NULL OR archived_at >= created_at
    ),

    CHECK (
        expires_at IS NULL OR expires_at >= created_at
    )
);


-- 2. NOTIFICATION PREFERENCES
CREATE TABLE IF NOT EXISTS notification_preferences (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER NOT NULL,

    notification_type TEXT NOT NULL CHECK (
        length(trim(notification_type)) > 0
    ),

    channel TEXT NOT NULL CHECK (
        channel IN ('in_app', 'email', 'whatsapp', 'sms')
    ),

    is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (
        is_enabled IN (0, 1)
    ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    UNIQUE (user_id, notification_type, channel)
);


-- 3. NOTIFICATION DELIVERIES
CREATE TABLE IF NOT EXISTS notification_deliveries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    notification_id INTEGER NOT NULL,

    channel TEXT NOT NULL CHECK (
        channel IN ('in_app', 'email', 'whatsapp', 'sms')
    ),

    delivery_status TEXT NOT NULL DEFAULT 'pending' CHECK (
        delivery_status IN (
            'pending',
            'processing',
            'sent',
            'delivered',
            'failed',
            'cancelled'
        )
    ),

    recipient TEXT,
    provider TEXT,
    provider_reference TEXT,

    attempt_number INTEGER NOT NULL DEFAULT 1 CHECK (
        attempt_number > 0
    ),

    error_message TEXT,

    attempted_at TEXT,
    delivered_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (notification_id)
        REFERENCES notifications(id)
        ON DELETE RESTRICT,

    UNIQUE (notification_id, channel, attempt_number),

    CHECK (
        delivery_status != 'delivered'
        OR delivered_at IS NOT NULL
    )
);


-- 4. NOTIFICATION EVENTS
CREATE TABLE IF NOT EXISTS notification_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    notification_id INTEGER NOT NULL,

    event_type TEXT NOT NULL CHECK (
        event_type IN (
            'created',
            'read',
            'unread',
            'archived',
            'unarchived',
            'delivery_attempted',
            'delivery_sent',
            'delivery_failed',
            'delivery_delivered',
            'expired'
        )
    ),

    old_status TEXT,
    new_status TEXT,

    description TEXT,

    performed_by INTEGER,

    metadata_json TEXT CHECK (
        metadata_json IS NULL OR json_valid(metadata_json)
    ),

    event_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (notification_id)
        REFERENCES notifications(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (performed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);


-- ============================================================
-- 5. INDEXES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
ON notifications(user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
ON notifications(user_id, is_read, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_type
ON notifications(notification_type);

CREATE INDEX IF NOT EXISTS idx_notifications_priority
ON notifications(priority);

CREATE INDEX IF NOT EXISTS idx_notifications_expiry
ON notifications(expires_at)
WHERE expires_at IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_notifications_archived
ON notifications(user_id, archived_at);

CREATE INDEX IF NOT EXISTS idx_notification_preferences_user
ON notification_preferences(user_id);

CREATE INDEX IF NOT EXISTS idx_notification_deliveries_status
ON notification_deliveries(delivery_status, created_at);

CREATE INDEX IF NOT EXISTS idx_notification_deliveries_notification
ON notification_deliveries(notification_id);

CREATE INDEX IF NOT EXISTS idx_notification_events_notification
ON notification_events(notification_id, event_time);

CREATE INDEX IF NOT EXISTS idx_notification_events_performed_by
ON notification_events(performed_by);


-- ============================================================
-- 6. IMMUTABLE NOTIFICATION EVENT HISTORY
-- ============================================================

CREATE TRIGGER IF NOT EXISTS prevent_notification_events_update
BEFORE UPDATE ON notification_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Notification events are immutable and cannot be updated'
    );
END;


CREATE TRIGGER IF NOT EXISTS prevent_notification_events_delete
BEFORE DELETE ON notification_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Notification events are immutable and cannot be deleted'
    );
END;


-- ============================================================
-- END OF MIGRATION 010
-- ============================================================
