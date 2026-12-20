
-- ============================================================
-- MIGRATION 024
-- INVENTORY RESERVATION WORKFLOW
-- ============================================================


-- ------------------------------------------------------------
-- 1. STOCK RESERVATIONS
-- One reservation per order.
-- ------------------------------------------------------------

CREATE TABLE stock_reservations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_id INTEGER NOT NULL UNIQUE,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (
            status IN (
                'active',
                'partially_processed',
                'completed'
            )
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at TEXT,

    CHECK (
        (
            status = 'completed'
            AND completed_at IS NOT NULL
        )
        OR
        (
            status != 'completed'
            AND completed_at IS NULL
        )
    ),

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT
);


-- Composite parent key for order-aware foreign keys.
CREATE UNIQUE INDEX idx_stock_reservations_id_order
ON stock_reservations (
    id,
    order_id
);


-- ------------------------------------------------------------
-- 2. STOCK RESERVATION ITEMS
-- One row per actual inventory requirement.
--
-- Normal products:
--   order_item_id is populated.
--   order_bundle_component_id is NULL.
--
-- Bundle components:
--   order_item_id is populated.
--   order_bundle_component_id references the immutable
--   order_bundle_components snapshot.
--
-- Bundle stock is never reserved separately.
-- ------------------------------------------------------------

CREATE TABLE stock_reservation_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    reservation_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,

    inventory_id INTEGER NOT NULL,

    order_item_id INTEGER NOT NULL,
    order_bundle_component_id INTEGER,

    product_id INTEGER NOT NULL,
    variant_id INTEGER,

    reserved_quantity INTEGER NOT NULL
        CHECK (reserved_quantity > 0),

    dispatched_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (dispatched_quantity >= 0),

    released_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (released_quantity >= 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Dispatched and released quantities cannot exceed
    -- the original reservation.
    CHECK (
        dispatched_quantity + released_quantity
        <= reserved_quantity
    ),

    FOREIGN KEY (reservation_id, order_id)
        REFERENCES stock_reservations(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (inventory_id)
        REFERENCES inventory(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_item_id, order_id)
        REFERENCES order_items(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_bundle_component_id, order_item_id)
        REFERENCES order_bundle_components(id, order_item_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT
);


-- ------------------------------------------------------------
-- 3. RESERVATION ITEM COMPOSITE KEY
-- Supports reservation-aware event references.
-- ------------------------------------------------------------

CREATE UNIQUE INDEX idx_stock_reservation_items_id_reservation
ON stock_reservation_items (
    id,
    reservation_id
);


-- ------------------------------------------------------------
-- 4. PREVENT DUPLICATE RESERVATION SOURCES
--
-- A normal order item can have one reservation row.
-- Each bundle component can have its own reservation row.
-- ------------------------------------------------------------

CREATE UNIQUE INDEX idx_stock_reservation_items_unique_source
ON stock_reservation_items (
    reservation_id,
    order_item_id,
    COALESCE(order_bundle_component_id, 0)
);


-- ------------------------------------------------------------
-- 5. RESERVATION ITEM LOOKUP INDEXES
-- ------------------------------------------------------------

CREATE INDEX idx_stock_reservation_items_inventory
ON stock_reservation_items (
    inventory_id
);

CREATE INDEX idx_stock_reservation_items_order_item
ON stock_reservation_items (
    order_item_id
);

CREATE INDEX idx_stock_reservation_items_bundle_component
ON stock_reservation_items (
    order_bundle_component_id
)
WHERE order_bundle_component_id IS NOT NULL;


-- ------------------------------------------------------------
-- 6. VALIDATE INVENTORY IDENTITY
--
-- Inventory product records use product_id.
-- Inventory variant records use variant_id.
--
-- The reservation item's product/variant identity must
-- match the selected inventory record.
-- ------------------------------------------------------------

CREATE TRIGGER validate_stock_reservation_inventory_insert
BEFORE INSERT ON stock_reservation_items
BEGIN

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM inventory i
            WHERE i.id = NEW.inventory_id
              AND (
                    (
                        i.product_id IS NOT NULL
                        AND i.product_id = NEW.product_id
                        AND NEW.variant_id IS NULL
                    )
                    OR
                    (
                        i.variant_id IS NOT NULL
                        AND i.variant_id = NEW.variant_id
                        AND NEW.variant_id IS NOT NULL
                    )
              )
        )
        THEN RAISE(
            ABORT,
            'Reservation inventory does not match product or variant'
        )
    END;

    -- Normal product reservation must match its order item.
    SELECT CASE
        WHEN NEW.order_bundle_component_id IS NULL
         AND NOT EXISTS (
            SELECT 1
            FROM order_items oi
            WHERE oi.id = NEW.order_item_id
              AND oi.order_id = NEW.order_id
              AND oi.product_id = NEW.product_id
              AND oi.variant_id IS NEW.variant_id
        )
        THEN RAISE(
            ABORT,
            'Reservation product does not match order item'
        )
    END;

    -- Bundle component reservation must match the immutable
    -- component snapshot belonging to this order item.
    SELECT CASE
        WHEN NEW.order_bundle_component_id IS NOT NULL
         AND NOT EXISTS (
            SELECT 1
            FROM order_bundle_components obc
            WHERE obc.id = NEW.order_bundle_component_id
              AND obc.order_item_id = NEW.order_item_id
              AND obc.component_product_id = NEW.product_id
              AND obc.component_variant_id IS NEW.variant_id
        )
        THEN RAISE(
            ABORT,
            'Reservation product does not match bundle component snapshot'
        )
    END;

END;


CREATE TRIGGER validate_stock_reservation_inventory_update
BEFORE UPDATE OF
    reservation_id,
    order_id,
    inventory_id,
    order_item_id,
    order_bundle_component_id,
    product_id,
    variant_id
ON stock_reservation_items
BEGIN

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM inventory i
            WHERE i.id = NEW.inventory_id
              AND (
                    (
                        i.product_id IS NOT NULL
                        AND i.product_id = NEW.product_id
                        AND NEW.variant_id IS NULL
                    )
                    OR
                    (
                        i.variant_id IS NOT NULL
                        AND i.variant_id = NEW.variant_id
                        AND NEW.variant_id IS NOT NULL
                    )
              )
        )
        THEN RAISE(
            ABORT,
            'Reservation inventory does not match product or variant'
        )
    END;

    SELECT CASE
        WHEN NEW.order_bundle_component_id IS NULL
         AND NOT EXISTS (
            SELECT 1
            FROM order_items oi
            WHERE oi.id = NEW.order_item_id
              AND oi.order_id = NEW.order_id
              AND oi.product_id = NEW.product_id
              AND oi.variant_id IS NEW.variant_id
        )
        THEN RAISE(
            ABORT,
            'Reservation product does not match order item'
        )
    END;

    SELECT CASE
        WHEN NEW.order_bundle_component_id IS NOT NULL
         AND NOT EXISTS (
            SELECT 1
            FROM order_bundle_components obc
            WHERE obc.id = NEW.order_bundle_component_id
              AND obc.order_item_id = NEW.order_item_id
              AND obc.component_product_id = NEW.product_id
              AND obc.component_variant_id IS NEW.variant_id
        )
        THEN RAISE(
            ABORT,
            'Reservation product does not match bundle component snapshot'
        )
    END;

END;


-- ------------------------------------------------------------
-- 7. STOCK RESERVATION EVENTS
-- Append-only history of reservation activity.
-- ------------------------------------------------------------

CREATE TABLE stock_reservation_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    reservation_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,

    reservation_item_id INTEGER,
    inventory_id INTEGER,

    shipment_id INTEGER,
    stock_movement_id INTEGER,

    event_type TEXT NOT NULL
        CHECK (
            event_type IN (
                'reservation_created',
                'stock_dispatched',
                'reservation_partially_released',
                'reservation_released',
                'reservation_completed'
            )
        ),

    quantity INTEGER
        CHECK (
            quantity IS NULL
            OR quantity > 0
        ),

    reserved_quantity_before INTEGER
        CHECK (
            reserved_quantity_before IS NULL
            OR reserved_quantity_before >= 0
        ),

    reserved_quantity_after INTEGER
        CHECK (
            reserved_quantity_after IS NULL
            OR reserved_quantity_after >= 0
        ),

    physical_quantity_before INTEGER
        CHECK (
            physical_quantity_before IS NULL
            OR physical_quantity_before >= 0
        ),

    physical_quantity_after INTEGER
        CHECK (
            physical_quantity_after IS NULL
            OR physical_quantity_after >= 0
        ),

    event_data TEXT
        CHECK (
            event_data IS NULL
            OR json_valid(event_data)
        ),

    created_by INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (reservation_id, order_id)
        REFERENCES stock_reservations(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (reservation_item_id, reservation_id)
        REFERENCES stock_reservation_items(id, reservation_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (inventory_id)
        REFERENCES inventory(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (shipment_id, order_id)
        REFERENCES shipments(id, order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (stock_movement_id)
        REFERENCES stock_movements(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    -- Item-level events require a quantity and inventory.
    CHECK (
        (
            reservation_item_id IS NULL
            AND inventory_id IS NULL
        )
        OR
        (
            reservation_item_id IS NOT NULL
            AND inventory_id IS NOT NULL
        )
    ),

    -- Physical and reserved snapshots must be recorded in pairs.
    CHECK (
        (
            reserved_quantity_before IS NULL
            AND reserved_quantity_after IS NULL
        )
        OR
        (
            reserved_quantity_before IS NOT NULL
            AND reserved_quantity_after IS NOT NULL
        )
    ),

    CHECK (
        (
            physical_quantity_before IS NULL
            AND physical_quantity_after IS NULL
        )
        OR
        (
            physical_quantity_before IS NOT NULL
            AND physical_quantity_after IS NOT NULL
        )
    ),

    -- Dispatch events require shipment and item references.
    CHECK (
        event_type != 'stock_dispatched'
        OR (
            reservation_item_id IS NOT NULL
            AND inventory_id IS NOT NULL
            AND shipment_id IS NOT NULL
            AND stock_movement_id IS NOT NULL
            AND quantity IS NOT NULL
        )
    ),

    -- Release events require item, inventory and movement references.
    CHECK (
        event_type NOT IN (
            'reservation_partially_released',
            'reservation_released'
        )
        OR (
            reservation_item_id IS NOT NULL
            AND inventory_id IS NOT NULL
            AND stock_movement_id IS NOT NULL
            AND quantity IS NOT NULL
        )
    ),

    -- Creation and completion events are order-level events.
    CHECK (
        event_type NOT IN (
            'reservation_created',
            'reservation_completed'
        )
        OR reservation_item_id IS NULL
    )
);


-- ------------------------------------------------------------
-- 8. RESERVATION EVENT INDEXES
-- ------------------------------------------------------------

CREATE INDEX idx_stock_reservation_events_reservation
ON stock_reservation_events (
    reservation_id,
    created_at DESC
);

CREATE INDEX idx_stock_reservation_events_item
ON stock_reservation_events (
    reservation_item_id,
    created_at DESC
)
WHERE reservation_item_id IS NOT NULL;

CREATE INDEX idx_stock_reservation_events_shipment
ON stock_reservation_events (
    shipment_id
)
WHERE shipment_id IS NOT NULL;

CREATE INDEX idx_stock_reservation_events_inventory
ON stock_reservation_events (
    inventory_id,
    created_at DESC
)
WHERE inventory_id IS NOT NULL;


-- ------------------------------------------------------------
-- 9. IMMUTABLE RESERVATION EVENT HISTORY
-- ------------------------------------------------------------

CREATE TRIGGER prevent_stock_reservation_event_update
BEFORE UPDATE ON stock_reservation_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Stock reservation events cannot be updated'
    );
END;


CREATE TRIGGER prevent_stock_reservation_event_delete
BEFORE DELETE ON stock_reservation_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Stock reservation events cannot be deleted'
    );
END;


-- ============================================================
-- END OF MIGRATION 024
-- ============================================================
