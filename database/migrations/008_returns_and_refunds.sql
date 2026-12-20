
-- ============================================================
-- Migration 008: Returns and Refund Requests
-- Mehran Autos Ecommerce
-- ============================================================

-- 1. COMPOSITE INDEXES FOR RELATIONSHIP VALIDATION

CREATE UNIQUE INDEX idx_orders_id_user_id
ON orders(id, user_id);

CREATE UNIQUE INDEX idx_payments_id_order_id
ON payments(id, order_id);


-- 2. RETURN REQUESTS

CREATE TABLE return_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    return_reference TEXT NOT NULL UNIQUE,

    order_id INTEGER NOT NULL,
    user_id INTEGER NOT NULL,

    return_status TEXT NOT NULL DEFAULT 'requested'
        CHECK (return_status IN (
            'requested',
            'under_review',
            'approved',
            'rejected',
            'awaiting_return',
            'return_in_transit',
            'received',
            'inspecting',
            'partially_approved',
            'approved_for_refund',
            'approved_for_replacement',
            'refund_processing',
            'replacement_processing',
            'completed',
            'cancelled'
        )),

    return_reason TEXT NOT NULL,
    customer_notes TEXT,
    admin_notes TEXT,

    requested_resolution TEXT NOT NULL
        CHECK (requested_resolution IN (
            'refund',
            'replacement'
        )),

    approved_by INTEGER,
    approved_at TEXT,

    received_at TEXT,
    inspected_at TEXT,
    completed_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TEXT,

    UNIQUE (id, order_id),

    FOREIGN KEY (order_id, user_id)
        REFERENCES orders(id, user_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (approved_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_return_requests_order
ON return_requests(order_id);

CREATE INDEX idx_return_requests_user
ON return_requests(user_id);

CREATE INDEX idx_return_requests_status
ON return_requests(return_status);

CREATE INDEX idx_return_requests_approved_by
ON return_requests(approved_by);

CREATE INDEX idx_return_requests_created_at
ON return_requests(created_at);

CREATE INDEX idx_return_requests_archived
ON return_requests(archived_at);


-- 3. RETURN ITEMS

CREATE TABLE return_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    return_request_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,
    order_item_id INTEGER NOT NULL,

    requested_quantity INTEGER NOT NULL
        CHECK (requested_quantity > 0),

    approved_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (
            approved_quantity >= 0
            AND approved_quantity <= requested_quantity
        ),

    received_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (
            received_quantity >= 0
            AND received_quantity <= approved_quantity
        ),

    accepted_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (accepted_quantity >= 0),

    rejected_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (rejected_quantity >= 0),

    item_condition TEXT
        CHECK (
            item_condition IS NULL
            OR item_condition IN (
                'unopened',
                'unused',
                'opened',
                'used',
                'damaged',
                'defective',
                'unknown'
            )
        ),

    inspection_notes TEXT,

    item_resolution TEXT
        CHECK (
            item_resolution IS NULL
            OR item_resolution IN (
                'refund',
                'replacement',
                'rejected'
            )
        ),

    restock_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (restock_status IN (
            'pending',
            'restocked',
            'damaged',
            'not_restockable'
        )),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (return_request_id, order_id)
        REFERENCES return_requests(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_item_id, order_id)
        REFERENCES order_items(id, order_id)
        ON DELETE RESTRICT,

    UNIQUE (return_request_id, order_item_id),

    CHECK (
        accepted_quantity + rejected_quantity
        <= received_quantity
    ),

    CHECK (
        restock_status != 'restocked'
        OR accepted_quantity > 0
    )
);

CREATE INDEX idx_return_items_request
ON return_items(return_request_id);

CREATE INDEX idx_return_items_order
ON return_items(order_id);

CREATE INDEX idx_return_items_order_item
ON return_items(order_item_id);

CREATE INDEX idx_return_items_restock
ON return_items(restock_status);


-- 4. RETURN EVENTS

CREATE TABLE return_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    return_request_id INTEGER NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'return_requested',
            'return_under_review',
            'return_approved',
            'return_rejected',
            'return_cancelled',
            'return_dispatched',
            'return_received',
            'return_inspection_started',
            'return_inspection_completed',
            'return_partially_approved',
            'refund_approved',
            'refund_processing',
            'refund_completed',
            'replacement_approved',
            'replacement_processing',
            'return_completed',
            'return_note_added'
        )),

    status TEXT NOT NULL
        CHECK (status IN (
            'requested',
            'under_review',
            'approved',
            'rejected',
            'awaiting_return',
            'return_in_transit',
            'received',
            'inspecting',
            'partially_approved',
            'approved_for_refund',
            'approved_for_replacement',
            'refund_processing',
            'replacement_processing',
            'completed',
            'cancelled'
        )),

    description TEXT,
    performed_by INTEGER,

    metadata_json TEXT
        CHECK (
            metadata_json IS NULL
            OR json_valid(metadata_json)
        ),

    event_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (return_request_id)
        REFERENCES return_requests(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (performed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_return_events_request
ON return_events(return_request_id);

CREATE INDEX idx_return_events_type
ON return_events(event_type);

CREATE INDEX idx_return_events_status
ON return_events(status);

CREATE INDEX idx_return_events_performed_by
ON return_events(performed_by);

CREATE INDEX idx_return_events_time
ON return_events(event_time);


-- 5. RETURN REFUNDS

CREATE TABLE return_refunds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    return_request_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,

    payment_id INTEGER NOT NULL,
    refund_id INTEGER NOT NULL,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (return_request_id, order_id)
        REFERENCES return_requests(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (payment_id, order_id)
        REFERENCES payments(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (refund_id, payment_id)
        REFERENCES refunds(id, payment_id)
        ON DELETE RESTRICT,

    UNIQUE (refund_id)
);

CREATE INDEX idx_return_refunds_request
ON return_refunds(return_request_id);

CREATE INDEX idx_return_refunds_order
ON return_refunds(order_id);

CREATE INDEX idx_return_refunds_payment
ON return_refunds(payment_id);


-- 6. PREVENT RETURN EVENT UPDATES

CREATE TRIGGER prevent_return_events_update
BEFORE UPDATE ON return_events
BEGIN
    SELECT RAISE(ABORT, 'Return events cannot be updated');
END;


-- 7. PREVENT RETURN EVENT DELETIONS

CREATE TRIGGER prevent_return_events_delete
BEFORE DELETE ON return_events
BEGIN
    SELECT RAISE(ABORT, 'Return events cannot be deleted');
END;


-- ============================================================
-- END OF MIGRATION 008
-- ============================================================
