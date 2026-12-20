
-- ============================================================
-- MIGRATION 025
-- SUPPLIER MANAGEMENT & PURCHASE ORDERS
-- ============================================================
--
-- Creates:
--   1. suppliers
--   2. supplier_products
--   3. purchase_orders
--   4. purchase_order_items
--   5. goods_receipts
--   6. goods_receipt_items
--   7. purchase_order_events
--
-- Integrates with existing:
--   products
--   product_variants
--   inventory
--   stock_movements
--   users
--
-- Stock updates are performed by application logic in a
-- transaction when a goods receipt is completed.
-- ============================================================


-- ============================================================
-- 1. SUPPLIERS
-- ============================================================

CREATE TABLE suppliers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    supplier_code TEXT NOT NULL UNIQUE,

    company_name TEXT NOT NULL,
    contact_person TEXT,

    email TEXT,
    phone TEXT,
    whatsapp TEXT,

    tax_number TEXT,

    address TEXT,
    city TEXT,
    state TEXT,
    postal_code TEXT,
    country TEXT NOT NULL DEFAULT 'Pakistan',

    payment_terms_days INTEGER NOT NULL DEFAULT 0
        CHECK (payment_terms_days >= 0),

    notes TEXT,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (
            status IN ('active', 'inactive', 'archived')
        ),

    created_by INTEGER,
    updated_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,

    CHECK (length(trim(supplier_code)) > 0),
    CHECK (length(trim(company_name)) > 0),

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_suppliers_company_name
ON suppliers(company_name);

CREATE INDEX idx_suppliers_status
ON suppliers(status);

CREATE INDEX idx_suppliers_phone
ON suppliers(phone);

CREATE INDEX idx_suppliers_deleted_at
ON suppliers(deleted_at);


-- ============================================================
-- 2. SUPPLIER PRODUCTS
-- ============================================================

CREATE TABLE supplier_products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    supplier_id INTEGER NOT NULL,

    product_id INTEGER NOT NULL,
    variant_id INTEGER,

    supplier_sku TEXT,
    supplier_product_name TEXT,

    purchase_cost_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (purchase_cost_paisa >= 0),

    minimum_order_quantity INTEGER NOT NULL DEFAULT 1
        CHECK (minimum_order_quantity > 0),

    lead_time_days INTEGER
        CHECK (
            lead_time_days IS NULL
            OR lead_time_days >= 0
        ),

    is_preferred INTEGER NOT NULL DEFAULT 0
        CHECK (is_preferred IN (0, 1)),

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (
            status IN ('active', 'inactive', 'archived')
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (
        supplier_sku IS NULL
        OR length(trim(supplier_sku)) > 0
    ),

    FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_supplier_products_supplier
ON supplier_products(supplier_id);

CREATE INDEX idx_supplier_products_product
ON supplier_products(product_id);

CREATE INDEX idx_supplier_products_variant
ON supplier_products(variant_id);

CREATE INDEX idx_supplier_products_status
ON supplier_products(status);

CREATE UNIQUE INDEX idx_supplier_products_product_without_variant
ON supplier_products(supplier_id, product_id)
WHERE variant_id IS NULL;

CREATE UNIQUE INDEX idx_supplier_products_variant_unique
ON supplier_products(supplier_id, variant_id)
WHERE variant_id IS NOT NULL;


-- ============================================================
-- 3. PURCHASE ORDERS
-- ============================================================

CREATE TABLE purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    purchase_order_number TEXT NOT NULL UNIQUE,

    supplier_id INTEGER NOT NULL,

    order_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expected_delivery_date TEXT,

    currency_code TEXT NOT NULL DEFAULT 'PKR'
        CHECK (length(currency_code) = 3),

    subtotal_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (subtotal_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (
            discount_paisa >= 0
            AND discount_paisa <= subtotal_paisa
        ),

    tax_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (tax_paisa >= 0),

    shipping_cost_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (shipping_cost_paisa >= 0),

    grand_total_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (grand_total_paisa >= 0),

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (
            status IN (
                'draft',
                'pending_approval',
                'approved',
                'partially_received',
                'fully_received',
                'cancelled',
                'closed'
            )
        ),

    supplier_reference TEXT,

    notes TEXT,

    created_by INTEGER,
    approved_by INTEGER,

    approved_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    cancelled_at TEXT,
    closed_at TEXT,

    CHECK (
        grand_total_paisa =
            subtotal_paisa
            - discount_paisa
            + tax_paisa
            + shipping_cost_paisa
    ),

    CHECK (
        expected_delivery_date IS NULL
        OR expected_delivery_date >= order_date
    ),

    CHECK (
        (status = 'cancelled' AND cancelled_at IS NOT NULL)
        OR
        (status != 'cancelled' AND cancelled_at IS NULL)
    ),

    CHECK (
        (status = 'closed' AND closed_at IS NOT NULL)
        OR
        (status != 'closed' AND closed_at IS NULL)
    ),

    CHECK (
        (approved_at IS NULL AND approved_by IS NULL)
        OR
        (approved_at IS NOT NULL AND approved_by IS NOT NULL)
    ),

    CHECK (length(trim(purchase_order_number)) > 0),

    FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (approved_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    UNIQUE (id, supplier_id)
);


CREATE INDEX idx_purchase_orders_supplier
ON purchase_orders(supplier_id);

CREATE INDEX idx_purchase_orders_status
ON purchase_orders(status);

CREATE INDEX idx_purchase_orders_order_date
ON purchase_orders(order_date);

CREATE INDEX idx_purchase_orders_expected_delivery
ON purchase_orders(expected_delivery_date);

CREATE INDEX idx_purchase_orders_created_by
ON purchase_orders(created_by);


-- ============================================================
-- 4. PURCHASE ORDER ITEMS
-- ============================================================

CREATE TABLE purchase_order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    purchase_order_id INTEGER NOT NULL,

    product_id INTEGER NOT NULL,
    variant_id INTEGER,

    supplier_product_id INTEGER,

    product_name_snapshot TEXT NOT NULL,
    sku_snapshot TEXT NOT NULL,
    variant_name_snapshot TEXT,

    ordered_quantity INTEGER NOT NULL
        CHECK (ordered_quantity > 0),

    received_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (
            received_quantity >= 0
            AND received_quantity <= ordered_quantity
        ),

    rejected_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (
            rejected_quantity >= 0
            AND rejected_quantity <= received_quantity
        ),

    unit_cost_paisa INTEGER NOT NULL
        CHECK (unit_cost_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (discount_paisa >= 0),

    tax_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (tax_paisa >= 0),

    line_total_paisa INTEGER NOT NULL
        CHECK (line_total_paisa >= 0),

    notes TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (length(trim(product_name_snapshot)) > 0),
    CHECK (length(trim(sku_snapshot)) > 0),

    CHECK (
        line_total_paisa =
            (ordered_quantity * unit_cost_paisa)
            - discount_paisa
            + tax_paisa
    ),

    FOREIGN KEY (purchase_order_id)
        REFERENCES purchase_orders(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (supplier_product_id)
        REFERENCES supplier_products(id)
        ON DELETE RESTRICT,

    UNIQUE (id, purchase_order_id)
);


CREATE INDEX idx_purchase_order_items_order
ON purchase_order_items(purchase_order_id);

CREATE INDEX idx_purchase_order_items_product
ON purchase_order_items(product_id);

CREATE INDEX idx_purchase_order_items_variant
ON purchase_order_items(variant_id);

CREATE INDEX idx_purchase_order_items_supplier_product
ON purchase_order_items(supplier_product_id);


-- ============================================================
-- 5. GOODS RECEIPTS
-- ============================================================

CREATE TABLE goods_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    receipt_number TEXT NOT NULL UNIQUE,

    purchase_order_id INTEGER NOT NULL,
    supplier_id INTEGER NOT NULL,

    supplier_delivery_reference TEXT,

    received_date TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (
            status IN ('draft', 'completed', 'cancelled')
        ),

    received_by INTEGER NOT NULL,

    notes TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    completed_at TEXT,
    cancelled_at TEXT,

    CHECK (
        (status = 'completed' AND completed_at IS NOT NULL)
        OR
        (status != 'completed' AND completed_at IS NULL)
    ),

    CHECK (
        (status = 'cancelled' AND cancelled_at IS NOT NULL)
        OR
        (status != 'cancelled' AND cancelled_at IS NULL)
    ),

    CHECK (length(trim(receipt_number)) > 0),

    FOREIGN KEY (purchase_order_id, supplier_id)
        REFERENCES purchase_orders(id, supplier_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (received_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    UNIQUE (id, purchase_order_id)
);


CREATE INDEX idx_goods_receipts_purchase_order
ON goods_receipts(purchase_order_id);

CREATE INDEX idx_goods_receipts_supplier
ON goods_receipts(supplier_id);

CREATE INDEX idx_goods_receipts_status
ON goods_receipts(status);

CREATE INDEX idx_goods_receipts_received_date
ON goods_receipts(received_date);


-- ============================================================
-- 6. GOODS RECEIPT ITEMS
-- ============================================================

CREATE TABLE goods_receipt_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    goods_receipt_id INTEGER NOT NULL,
    purchase_order_id INTEGER NOT NULL,

    purchase_order_item_id INTEGER NOT NULL,

    inventory_id INTEGER NOT NULL,

    quantity_received INTEGER NOT NULL
        CHECK (quantity_received > 0),

    quantity_accepted INTEGER NOT NULL
        CHECK (
            quantity_accepted >= 0
            AND quantity_accepted <= quantity_received
        ),

    quantity_rejected INTEGER NOT NULL
        CHECK (
            quantity_rejected >= 0
            AND quantity_rejected <= quantity_received
        ),

    unit_cost_paisa INTEGER NOT NULL
        CHECK (unit_cost_paisa >= 0),

    rejection_reason TEXT,
    notes TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (
        quantity_accepted + quantity_rejected =
        quantity_received
    ),

    CHECK (
        quantity_rejected = 0
        OR (
            rejection_reason IS NOT NULL
            AND length(trim(rejection_reason)) > 0
        )
    ),

    FOREIGN KEY (goods_receipt_id, purchase_order_id)
        REFERENCES goods_receipts(id, purchase_order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (purchase_order_item_id, purchase_order_id)
        REFERENCES purchase_order_items(id, purchase_order_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (inventory_id)
        REFERENCES inventory(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_goods_receipt_items_receipt
ON goods_receipt_items(goods_receipt_id);

CREATE INDEX idx_goods_receipt_items_order_item
ON goods_receipt_items(purchase_order_item_id);

CREATE INDEX idx_goods_receipt_items_inventory
ON goods_receipt_items(inventory_id);


-- ============================================================
-- 7. PURCHASE ORDER EVENTS
-- ============================================================

CREATE TABLE purchase_order_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    purchase_order_id INTEGER NOT NULL,

    event_type TEXT NOT NULL,

    old_status TEXT,
    new_status TEXT,

    description TEXT,

    metadata TEXT
        CHECK (
            metadata IS NULL
            OR json_valid(metadata)
        ),

    performed_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (length(trim(event_type)) > 0),

    FOREIGN KEY (purchase_order_id)
        REFERENCES purchase_orders(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (performed_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_purchase_order_events_order
ON purchase_order_events(purchase_order_id);

CREATE INDEX idx_purchase_order_events_type
ON purchase_order_events(event_type);

CREATE INDEX idx_purchase_order_events_created_at
ON purchase_order_events(created_at);

CREATE INDEX idx_purchase_order_events_performed_by
ON purchase_order_events(performed_by);


-- ============================================================
-- VALIDATION TRIGGERS
-- ============================================================


-- ------------------------------------------------------------
-- Supplier product must belong to the same supplier as PO.
-- ------------------------------------------------------------

CREATE TRIGGER trg_purchase_order_item_supplier_match_insert
BEFORE INSERT ON purchase_order_items
WHEN NEW.supplier_product_id IS NOT NULL
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM supplier_products sp
            INNER JOIN purchase_orders po
                ON po.supplier_id = sp.supplier_id
            WHERE sp.id = NEW.supplier_product_id
              AND po.id = NEW.purchase_order_id
              AND sp.product_id = NEW.product_id
              AND (
                    sp.variant_id IS NEW.variant_id
              )
        )
        THEN RAISE(
            ABORT,
            'Supplier product does not match purchase order supplier or product'
        )
    END;
END;


CREATE TRIGGER trg_purchase_order_item_supplier_match_update
BEFORE UPDATE OF
    purchase_order_id,
    product_id,
    variant_id,
    supplier_product_id
ON purchase_order_items
WHEN NEW.supplier_product_id IS NOT NULL
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM supplier_products sp
            INNER JOIN purchase_orders po
                ON po.supplier_id = sp.supplier_id
            WHERE sp.id = NEW.supplier_product_id
              AND po.id = NEW.purchase_order_id
              AND sp.product_id = NEW.product_id
              AND (
                    sp.variant_id IS NEW.variant_id
              )
        )
        THEN RAISE(
            ABORT,
            'Supplier product does not match purchase order supplier or product'
        )
    END;
END;


-- ------------------------------------------------------------
-- Goods receipt inventory must match the PO item product.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipt_inventory_match_insert
BEFORE INSERT ON goods_receipt_items
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM purchase_order_items poi
            INNER JOIN inventory i
                ON i.id = NEW.inventory_id
            WHERE poi.id = NEW.purchase_order_item_id
              AND poi.purchase_order_id = NEW.purchase_order_id
              AND (
                    (
                        poi.variant_id IS NULL
                        AND i.product_id = poi.product_id
                        AND i.variant_id IS NULL
                    )
                    OR
                    (
                        poi.variant_id IS NOT NULL
                        AND i.variant_id = poi.variant_id
                        AND i.product_id IS NULL
                    )
              )
        )
        THEN RAISE(
            ABORT,
            'Goods receipt inventory does not match purchase order item'
        )
    END;
END;


CREATE TRIGGER trg_goods_receipt_inventory_match_update
BEFORE UPDATE OF
    purchase_order_id,
    purchase_order_item_id,
    inventory_id
ON goods_receipt_items
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM purchase_order_items poi
            INNER JOIN inventory i
                ON i.id = NEW.inventory_id
            WHERE poi.id = NEW.purchase_order_item_id
              AND poi.purchase_order_id = NEW.purchase_order_id
              AND (
                    (
                        poi.variant_id IS NULL
                        AND i.product_id = poi.product_id
                        AND i.variant_id IS NULL
                    )
                    OR
                    (
                        poi.variant_id IS NOT NULL
                        AND i.variant_id = poi.variant_id
                        AND i.product_id IS NULL
                    )
              )
        )
        THEN RAISE(
            ABORT,
            'Goods receipt inventory does not match purchase order item'
        )
    END;
END;


-- ------------------------------------------------------------
-- Completed receipts cannot be changed or deleted.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipts_completed_immutable_update
BEFORE UPDATE ON goods_receipts
WHEN OLD.status = 'completed'
BEGIN
    SELECT RAISE(
        ABORT,
        'Completed goods receipts are immutable'
    );
END;


CREATE TRIGGER trg_goods_receipts_completed_immutable_delete
BEFORE DELETE ON goods_receipts
WHEN OLD.status = 'completed'
BEGIN
    SELECT RAISE(
        ABORT,
        'Completed goods receipts cannot be deleted'
    );
END;


-- ------------------------------------------------------------
-- Receipt items cannot change after their receipt completes.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipt_items_completed_immutable_insert
BEFORE INSERT ON goods_receipt_items
WHEN EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = NEW.goods_receipt_id
      AND gr.status = 'completed'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Cannot add items to a completed goods receipt'
    );
END;


CREATE TRIGGER trg_goods_receipt_items_completed_immutable_update
BEFORE UPDATE ON goods_receipt_items
WHEN EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = OLD.goods_receipt_id
      AND gr.status = 'completed'
)
OR EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = NEW.goods_receipt_id
      AND gr.status = 'completed'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Items of completed goods receipts are immutable'
    );
END;


CREATE TRIGGER trg_goods_receipt_items_completed_immutable_delete
BEFORE DELETE ON goods_receipt_items
WHEN EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = OLD.goods_receipt_id
      AND gr.status = 'completed'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Items of completed goods receipts cannot be deleted'
    );
END;


-- ------------------------------------------------------------
-- Purchase order event history is append-only.
-- ------------------------------------------------------------

CREATE TRIGGER trg_purchase_order_events_immutable_update
BEFORE UPDATE ON purchase_order_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Purchase order events are immutable'
    );
END;


CREATE TRIGGER trg_purchase_order_events_immutable_delete
BEFORE DELETE ON purchase_order_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Purchase order events cannot be deleted'
    );
END;


-- ============================================================
-- END OF MIGRATION 025
-- ============================================================

-- ============================================================
-- MIGRATION 025 - ADDITIONAL WORKFLOW SAFEGUARDS
-- ============================================================

-- ------------------------------------------------------------
-- 1. Goods receipts can only be created for approved POs.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipts_require_approved_po_insert
BEFORE INSERT ON goods_receipts
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM purchase_orders po
            WHERE po.id = NEW.purchase_order_id
              AND po.supplier_id = NEW.supplier_id
              AND po.status IN ('approved', 'partially_received')
        )
        THEN RAISE(
            ABORT,
            'Goods receipts require an approved or partially received purchase order'
        )
    END;
END;


-- ------------------------------------------------------------
-- 2. Receipt PO and supplier cannot be changed to an
--    ineligible purchase order.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipts_require_approved_po_update
BEFORE UPDATE OF purchase_order_id, supplier_id ON goods_receipts
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM purchase_orders po
            WHERE po.id = NEW.purchase_order_id
              AND po.supplier_id = NEW.supplier_id
              AND po.status IN ('approved', 'partially_received')
        )
        THEN RAISE(
            ABORT,
            'Goods receipts require an approved or partially received purchase order'
        )
    END;
END;


-- ------------------------------------------------------------
-- 3. A receipt can only be completed from draft status.
--    It must contain at least one item.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipts_validate_completion
BEFORE UPDATE OF status ON goods_receipts
WHEN NEW.status = 'completed'
BEGIN
    SELECT CASE
        WHEN OLD.status != 'draft'
        THEN RAISE(
            ABORT,
            'Only draft goods receipts can be completed'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM goods_receipt_items gri
            WHERE gri.goods_receipt_id = OLD.id
        )
        THEN RAISE(
            ABORT,
            'A goods receipt must contain at least one item before completion'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM purchase_orders po
            WHERE po.id = NEW.purchase_order_id
              AND po.status IN ('approved', 'partially_received')
        )
        THEN RAISE(
            ABORT,
            'Cannot complete a receipt for an ineligible purchase order'
        )
    END;
END;


-- ------------------------------------------------------------
-- 4. Receipt items can only be inserted into draft receipts.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipt_items_require_draft_insert
BEFORE INSERT ON goods_receipt_items
WHEN NOT EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = NEW.goods_receipt_id
      AND gr.status = 'draft'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Receipt items can only be added to draft goods receipts'
    );
END;


-- ------------------------------------------------------------
-- 5. Receipt items can only be updated while the old and
--    new parent receipts are both draft.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipt_items_require_draft_update
BEFORE UPDATE ON goods_receipt_items
WHEN NOT EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = OLD.goods_receipt_id
      AND gr.status = 'draft'
)
OR NOT EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = NEW.goods_receipt_id
      AND gr.status = 'draft'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Receipt items can only be changed while their receipts are drafts'
    );
END;


-- ------------------------------------------------------------
-- 6. Receipt items cannot be deleted after their receipt
--    has left draft status.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipt_items_require_draft_delete
BEFORE DELETE ON goods_receipt_items
WHEN NOT EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.id = OLD.goods_receipt_id
      AND gr.status = 'draft'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Receipt items can only be deleted while their receipt is a draft'
    );
END;


-- ------------------------------------------------------------
-- 7. Prevent over-receiving across multiple receipts.
--    Draft and completed receipts count toward the limit.
--    Cancelled receipts do not count.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipt_items_prevent_overreceiving_insert
BEFORE INSERT ON goods_receipt_items
BEGIN
    SELECT CASE
        WHEN (
            SELECT COALESCE(SUM(gri.quantity_received), 0)
            FROM goods_receipt_items gri
            INNER JOIN goods_receipts gr
                ON gr.id = gri.goods_receipt_id
            WHERE gri.purchase_order_item_id =
                  NEW.purchase_order_item_id
              AND gr.status IN ('draft', 'completed')
        ) + NEW.quantity_received > (
            SELECT poi.ordered_quantity
            FROM purchase_order_items poi
            WHERE poi.id = NEW.purchase_order_item_id
        )
        THEN RAISE(
            ABORT,
            'Total received quantity cannot exceed the purchase order quantity'
        )
    END;
END;


-- ------------------------------------------------------------
-- 8. Apply the same over-receiving protection to updates.
--    Exclude the existing row from the calculation.
-- ------------------------------------------------------------

CREATE TRIGGER trg_goods_receipt_items_prevent_overreceiving_update
BEFORE UPDATE OF
    purchase_order_item_id,
    quantity_received,
    goods_receipt_id
ON goods_receipt_items
BEGIN
    SELECT CASE
        WHEN (
            SELECT COALESCE(SUM(gri.quantity_received), 0)
            FROM goods_receipt_items gri
            INNER JOIN goods_receipts gr
                ON gr.id = gri.goods_receipt_id
            WHERE gri.purchase_order_item_id =
                  NEW.purchase_order_item_id
              AND gr.status IN ('draft', 'completed')
              AND gri.id != OLD.id
        ) + NEW.quantity_received > (
            SELECT poi.ordered_quantity
            FROM purchase_order_items poi
            WHERE poi.id = NEW.purchase_order_item_id
        )
        THEN RAISE(
            ABORT,
            'Total received quantity cannot exceed the purchase order quantity'
        )
    END;
END;


-- ------------------------------------------------------------
-- 9. Protect purchase order item identity and financial
--    snapshots after receipt history has been created.
--    Received/rejected counters remain updateable by the
--    application when a receipt is completed.
-- ------------------------------------------------------------

CREATE TRIGGER trg_purchase_order_items_protect_receipt_history
BEFORE UPDATE OF
    purchase_order_id,
    product_id,
    variant_id,
    supplier_product_id,
    product_name_snapshot,
    sku_snapshot,
    variant_name_snapshot,
    ordered_quantity,
    unit_cost_paisa,
    discount_paisa,
    tax_paisa,
    line_total_paisa
ON purchase_order_items
WHEN EXISTS (
    SELECT 1
    FROM goods_receipt_items gri
    WHERE gri.purchase_order_item_id = OLD.id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Purchase order item details cannot be changed after receipt history exists'
    );
END;


-- ------------------------------------------------------------
-- 10. Prevent deleting purchase order items with receipt
--     history, including cancelled receipt history.
-- ------------------------------------------------------------

CREATE TRIGGER trg_purchase_order_items_protect_receipt_delete
BEFORE DELETE ON purchase_order_items
WHEN EXISTS (
    SELECT 1
    FROM goods_receipt_items gri
    WHERE gri.purchase_order_item_id = OLD.id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Purchase order items with receipt history cannot be deleted'
    );
END;


-- ------------------------------------------------------------
-- 11. Do not cancel or close a PO while it has an active
--     (non-cancelled) goods receipt.
-- ------------------------------------------------------------

CREATE TRIGGER trg_purchase_orders_protect_active_receipts
BEFORE UPDATE OF status ON purchase_orders
WHEN NEW.status IN ('cancelled', 'closed')
AND EXISTS (
    SELECT 1
    FROM goods_receipts gr
    WHERE gr.purchase_order_id = OLD.id
      AND gr.status IN ('draft', 'completed')
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Cancel or resolve active goods receipts before cancelling or closing the purchase order'
    );
END;


-- ------------------------------------------------------------
-- 12. A PO cannot be marked fully received unless every
--     item has had its full ordered quantity received.
-- ------------------------------------------------------------

CREATE TRIGGER trg_purchase_orders_validate_fully_received
BEFORE UPDATE OF status ON purchase_orders
WHEN NEW.status = 'fully_received'
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM purchase_order_items poi
            WHERE poi.purchase_order_id = NEW.id
        )
        THEN RAISE(
            ABORT,
            'A purchase order without items cannot be fully received'
        )
    END;

    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM purchase_order_items poi
            WHERE poi.purchase_order_id = NEW.id
              AND poi.received_quantity < poi.ordered_quantity
        )
        THEN RAISE(
            ABORT,
            'All purchase order items must be fully received before closing as fully received'
        )
    END;
END;
-- ============================================================
-- MIGRATION 025 WORKFLOW CORRECTIONS
-- ============================================================

-- A fully received purchase order must be closable.
-- Cancellation remains blocked if any receipt is draft
-- or completed, because received goods need a separate
-- reversal/return workflow.

DROP TRIGGER IF EXISTS trg_purchase_orders_protect_active_receipts;

CREATE TRIGGER trg_purchase_orders_protect_active_receipts
BEFORE UPDATE OF status ON purchase_orders
WHEN OLD.status <> NEW.status
AND (
    (
        NEW.status = 'cancelled'
        AND EXISTS (
            SELECT 1
            FROM goods_receipts
            WHERE purchase_order_id = OLD.id
              AND status IN ('draft', 'completed')
        )
    )
    OR
    (
        NEW.status = 'closed'
        AND (
            OLD.status <> 'fully_received'
            OR EXISTS (
                SELECT 1
                FROM goods_receipts
                WHERE purchase_order_id = OLD.id
                  AND status = 'draft'
            )
        )
    )
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Purchase order cannot be cancelled or closed in its current receipt state'
    );
END;


-- Cancelled receipt headers are immutable.
-- Corrections must use a separate reversal workflow.

CREATE TRIGGER IF NOT EXISTS trg_cancelled_goods_receipts_no_update
BEFORE UPDATE ON goods_receipts
WHEN OLD.status = 'cancelled'
BEGIN
    SELECT RAISE(
        ABORT,
        'Cancelled goods receipts cannot be updated'
    );
END;

CREATE TRIGGER IF NOT EXISTS trg_cancelled_goods_receipts_no_delete
BEFORE DELETE ON goods_receipts
WHEN OLD.status = 'cancelled'
BEGIN
    SELECT RAISE(
        ABORT,
        'Cancelled goods receipts cannot be deleted'
    );
END;