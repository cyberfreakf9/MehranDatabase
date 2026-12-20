
-- ============================================================
-- MIGRATION 023
-- PRODUCT STOCK AND PRICE ALERTS
-- ============================================================

-- ------------------------------------------------------------
-- 1. PRODUCT ALERTS
-- ------------------------------------------------------------

CREATE TABLE product_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    user_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    variant_id INTEGER,

    alert_type TEXT NOT NULL
        CHECK (
            alert_type IN (
                'back_in_stock',
                'price_drop'
            )
        ),

    baseline_price_paisa INTEGER
        CHECK (
            baseline_price_paisa IS NULL
            OR baseline_price_paisa > 0
        ),

    target_price_paisa INTEGER
        CHECK (
            target_price_paisa IS NULL
            OR target_price_paisa > 0
        ),

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (
            status IN (
                'active',
                'triggered',
                'cancelled',
                'expired'
            )
        ),

    triggered_at TEXT,

    expires_at TEXT
        CHECK (
            expires_at IS NULL
            OR expires_at > created_at
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Stock alerts do not use price fields.
    -- Price alerts require a baseline price.
    CHECK (
        (
            alert_type = 'back_in_stock'
            AND baseline_price_paisa IS NULL
            AND target_price_paisa IS NULL
        )
        OR
        (
            alert_type = 'price_drop'
            AND baseline_price_paisa IS NOT NULL
            AND baseline_price_paisa > 0
            AND (
                target_price_paisa IS NULL
                OR (
                    target_price_paisa > 0
                    AND target_price_paisa < baseline_price_paisa
                )
            )
        )
    ),

    -- Triggered alerts must have a trigger timestamp.
    CHECK (
        (
            status = 'triggered'
            AND triggered_at IS NOT NULL
        )
        OR
        (
            status != 'triggered'
            AND triggered_at IS NULL
        )
    ),

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    -- Ensures the selected variant belongs to this product.
    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT
);


-- ------------------------------------------------------------
-- 2. PRODUCT ALERT EVENTS
-- ------------------------------------------------------------

CREATE TABLE product_alert_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    alert_id INTEGER NOT NULL,

    event_type TEXT NOT NULL
        CHECK (
            event_type IN (
                'created',
                'triggered',
                'cancelled',
                'expired'
            )
        ),

    event_data TEXT
        CHECK (
            event_data IS NULL
            OR json_valid(event_data)
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (alert_id)
        REFERENCES product_alerts(id)
        ON DELETE RESTRICT
);


-- ------------------------------------------------------------
-- 3. CUSTOMER ALERT INDEXES
-- ------------------------------------------------------------

CREATE INDEX idx_product_alerts_user_created
ON product_alerts (
    user_id,
    created_at DESC
);


CREATE INDEX idx_product_alerts_product
ON product_alerts (
    product_id
);


CREATE INDEX idx_product_alerts_variant
ON product_alerts (
    variant_id
);


-- ------------------------------------------------------------
-- 4. ACTIVE ALERT PROCESSING INDEXES
-- ------------------------------------------------------------

CREATE INDEX idx_product_alerts_active_stock
ON product_alerts (
    product_id,
    variant_id
)
WHERE
    alert_type = 'back_in_stock'
    AND status = 'active';


CREATE INDEX idx_product_alerts_active_price
ON product_alerts (
    product_id,
    variant_id
)
WHERE
    alert_type = 'price_drop'
    AND status = 'active';


-- ------------------------------------------------------------
-- 5. PREVENT DUPLICATE ACTIVE ALERTS
-- ------------------------------------------------------------

CREATE UNIQUE INDEX idx_product_alerts_unique_active
ON product_alerts (
    user_id,
    product_id,
    COALESCE(variant_id, 0),
    alert_type
)
WHERE status = 'active';


-- ------------------------------------------------------------
-- 6. ALERT EVENT INDEX
-- ------------------------------------------------------------

CREATE INDEX idx_product_alert_events_alert
ON product_alert_events (
    alert_id,
    created_at DESC
);


-- ------------------------------------------------------------
-- 7. IMMUTABLE ALERT EVENT HISTORY
-- ------------------------------------------------------------

CREATE TRIGGER prevent_product_alert_event_update
BEFORE UPDATE ON product_alert_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Product alert events cannot be updated'
    );
END;


CREATE TRIGGER prevent_product_alert_event_delete
BEFORE DELETE ON product_alert_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Product alert events cannot be deleted'
    );
END;


-- ============================================================
-- END OF MIGRATION 023
-- ============================================================
