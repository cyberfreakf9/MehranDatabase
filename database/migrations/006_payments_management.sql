
-- ============================================================
-- Mehran Autos
-- Migration 006: Payments Management
-- ============================================================

-- ============================================================
-- TABLE 1: payments
-- ============================================================

CREATE TABLE payments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_id INTEGER NOT NULL,

    payment_reference TEXT NOT NULL UNIQUE,

    gateway_reference TEXT,

    payment_method TEXT NOT NULL
        CHECK (
            payment_method IN (
                'cod',
                'bank_transfer',
                'online'
            )
        ),

    payment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            payment_status IN (
                'pending',
                'processing',
                'succeeded',
                'failed',
                'cancelled'
            )
        ),

    amount_paisa INTEGER NOT NULL
        CHECK (amount_paisa > 0),

    currency TEXT NOT NULL DEFAULT 'PKR'
        CHECK (currency = 'PKR'),

    gateway_name TEXT,

    failure_reason TEXT,

    paid_at TEXT,

    verified_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT
);

-- Payment indexes

CREATE UNIQUE INDEX idx_payments_gateway_reference
ON payments(gateway_reference)
WHERE gateway_reference IS NOT NULL;

CREATE INDEX idx_payments_order_id
ON payments(order_id);

CREATE INDEX idx_payments_status
ON payments(payment_status);

CREATE INDEX idx_payments_method
ON payments(payment_method);

CREATE INDEX idx_payments_created_at
ON payments(created_at);


-- ============================================================
-- TABLE 2: refunds
-- ============================================================

CREATE TABLE refunds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    payment_id INTEGER NOT NULL,

    refund_reference TEXT NOT NULL UNIQUE,

    gateway_refund_reference TEXT,

    amount_paisa INTEGER NOT NULL
        CHECK (amount_paisa > 0),

    refund_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            refund_status IN (
                'pending',
                'processing',
                'succeeded',
                'failed',
                'cancelled'
            )
        ),

    refund_reason TEXT,

    processed_by INTEGER,

    processed_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (payment_id)
        REFERENCES payments(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (processed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- Refund indexes

CREATE UNIQUE INDEX idx_refunds_gateway_reference
ON refunds(gateway_refund_reference)
WHERE gateway_refund_reference IS NOT NULL;

CREATE UNIQUE INDEX idx_refunds_id_payment_id
ON refunds(id, payment_id);

CREATE INDEX idx_refunds_payment_id
ON refunds(payment_id);

CREATE INDEX idx_refunds_status
ON refunds(refund_status);

CREATE INDEX idx_refunds_created_at
ON refunds(created_at);

CREATE INDEX idx_refunds_processed_by
ON refunds(processed_by);


-- ============================================================
-- TABLE 3: payment_events
-- Immutable payment and refund event history
-- ============================================================

CREATE TABLE payment_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    payment_id INTEGER NOT NULL,

    refund_id INTEGER,

    event_type TEXT NOT NULL
        CHECK (
            event_type IN (
                'payment_initiated',
                'payment_processing',
                'payment_succeeded',
                'payment_failed',
                'payment_cancelled',
                'bank_transfer_submitted',
                'bank_transfer_verified',
                'bank_transfer_rejected',
                'cod_collected',
                'refund_initiated',
                'refund_processing',
                'refund_succeeded',
                'refund_failed',
                'refund_cancelled'
            )
        ),

    description TEXT,

    performed_by INTEGER,

    metadata_json TEXT
        CHECK (
            metadata_json IS NULL
            OR json_valid(metadata_json)
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (payment_id)
        REFERENCES payments(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (refund_id, payment_id)
        REFERENCES refunds(id, payment_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (performed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- Payment event indexes

CREATE INDEX idx_payment_events_payment_id
ON payment_events(payment_id);

CREATE INDEX idx_payment_events_refund_id
ON payment_events(refund_id)
WHERE refund_id IS NOT NULL;

CREATE INDEX idx_payment_events_type
ON payment_events(event_type);

CREATE INDEX idx_payment_events_performed_by
ON payment_events(performed_by);

CREATE INDEX idx_payment_events_created_at
ON payment_events(created_at);


-- ============================================================
-- IMMUTABILITY PROTECTION
-- Prevent modification or deletion of payment events.
-- ============================================================

CREATE TRIGGER prevent_payment_events_update
BEFORE UPDATE ON payment_events
BEGIN
    SELECT RAISE(ABORT, 'Payment events cannot be updated');
END;

CREATE TRIGGER prevent_payment_events_delete
BEFORE DELETE ON payment_events
BEGIN
    SELECT RAISE(ABORT, 'Payment events cannot be deleted');
END;


-- ============================================================
-- END OF MIGRATION 006
-- ============================================================
