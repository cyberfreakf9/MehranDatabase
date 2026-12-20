
-- ============================================================
-- Migration 007: Shipping and Delivery Management
-- Mehran Autos Ecommerce
-- ============================================================

-- 1. SHIPPING METHODS
CREATE TABLE shipping_methods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    description TEXT,

    delivery_type TEXT NOT NULL
        CHECK (delivery_type IN (
            'standard',
            'express',
            'same_day',
            'store_pickup'
        )),

    base_cost_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (base_cost_paisa >= 0),

    estimated_min_days INTEGER NOT NULL DEFAULT 0
        CHECK (estimated_min_days >= 0),

    estimated_max_days INTEGER NOT NULL DEFAULT 0
        CHECK (estimated_max_days >= estimated_min_days),

    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TEXT
);

CREATE INDEX idx_shipping_methods_active
ON shipping_methods(is_active);

CREATE INDEX idx_shipping_methods_delivery_type
ON shipping_methods(delivery_type);


-- 2. COURIER COMPANIES
CREATE TABLE courier_companies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    contact_phone TEXT,
    contact_email TEXT,
    website_url TEXT,
    tracking_url_template TEXT,

    is_active INTEGER NOT NULL DEFAULT 1
        CHECK (is_active IN (0, 1)),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TEXT
);

CREATE INDEX idx_courier_companies_active
ON courier_companies(is_active);


-- 3. SHIPMENTS
CREATE TABLE shipments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL,
    shipping_method_id INTEGER NOT NULL,
    courier_company_id INTEGER,

    shipment_reference TEXT NOT NULL UNIQUE,
    tracking_number TEXT,

    shipment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (shipment_status IN (
            'pending',
            'preparing',
            'packed',
            'dispatched',
            'in_transit',
            'out_for_delivery',
            'delivered',
            'delivery_failed',
            'returned',
            'cancelled'
        )),

    shipping_cost_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (shipping_cost_paisa >= 0),

    shipped_at TEXT,
    estimated_delivery_at TEXT,
    delivered_at TEXT,
    delivery_notes TEXT,
    created_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TEXT,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (shipping_method_id)
        REFERENCES shipping_methods(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (courier_company_id)
        REFERENCES courier_companies(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    CHECK (
        shipment_status != 'delivered'
        OR delivered_at IS NOT NULL
    )
);

CREATE INDEX idx_shipments_order_id
ON shipments(order_id);

CREATE INDEX idx_shipments_status
ON shipments(shipment_status);

CREATE INDEX idx_shipments_courier
ON shipments(courier_company_id);

CREATE INDEX idx_shipments_shipping_method
ON shipments(shipping_method_id);

CREATE INDEX idx_shipments_tracking_number
ON shipments(tracking_number)
WHERE tracking_number IS NOT NULL;

CREATE INDEX idx_shipments_created_by
ON shipments(created_by);


-- 4. COMPOSITE INDEXES FOR OWNERSHIP VALIDATION
CREATE UNIQUE INDEX idx_shipments_id_order_id
ON shipments(id, order_id);

CREATE UNIQUE INDEX idx_order_items_id_order_id
ON order_items(id, order_id);


-- 5. SHIPMENT ITEMS
CREATE TABLE shipment_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shipment_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,
    order_item_id INTEGER NOT NULL,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (shipment_id, order_id)
        REFERENCES shipments(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_item_id, order_id)
        REFERENCES order_items(id, order_id)
        ON DELETE RESTRICT,

    UNIQUE (shipment_id, order_item_id)
);

CREATE INDEX idx_shipment_items_order_item
ON shipment_items(order_item_id);

CREATE INDEX idx_shipment_items_order_id
ON shipment_items(order_id);


-- 6. SHIPMENT EVENTS
CREATE TABLE shipment_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    shipment_id INTEGER NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'shipment_created',
            'shipment_preparing',
            'shipment_packed',
            'shipment_dispatched',
            'shipment_in_transit',
            'shipment_out_for_delivery',
            'shipment_delivered',
            'shipment_delivery_failed',
            'shipment_returned',
            'shipment_cancelled',
            'tracking_updated',
            'delivery_note_added'
        )),

    status TEXT NOT NULL
        CHECK (status IN (
            'pending',
            'preparing',
            'packed',
            'dispatched',
            'in_transit',
            'out_for_delivery',
            'delivered',
            'delivery_failed',
            'returned',
            'cancelled'
        )),

    description TEXT,
    location TEXT,
    performed_by INTEGER,

    event_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (shipment_id)
        REFERENCES shipments(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (performed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_shipment_events_shipment
ON shipment_events(shipment_id);

CREATE INDEX idx_shipment_events_type
ON shipment_events(event_type);

CREATE INDEX idx_shipment_events_status
ON shipment_events(status);

CREATE INDEX idx_shipment_events_performed_by
ON shipment_events(performed_by);

CREATE INDEX idx_shipment_events_event_time
ON shipment_events(event_time);


-- 7. PREVENT SHIPMENT EVENT UPDATES
CREATE TRIGGER prevent_shipment_events_update
BEFORE UPDATE ON shipment_events
BEGIN
    SELECT RAISE(ABORT, 'Shipment events cannot be updated');
END;


-- 8. PREVENT SHIPMENT EVENT DELETIONS
CREATE TRIGGER prevent_shipment_events_delete
BEFORE DELETE ON shipment_events
BEGIN
    SELECT RAISE(ABORT, 'Shipment events cannot be deleted');
END;


-- ============================================================
-- END OF MIGRATION 007
-- ============================================================
