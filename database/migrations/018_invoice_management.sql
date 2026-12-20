
-- ============================================================
-- MIGRATION 018: INVOICE MANAGEMENT
-- Mehran Autos
-- ============================================================

-- ------------------------------------------------------------
-- 1. INVOICES
-- One original invoice per order.
-- ------------------------------------------------------------

CREATE TABLE invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_id INTEGER NOT NULL UNIQUE,

    invoice_number TEXT NOT NULL UNIQUE
        CHECK (length(trim(invoice_number)) > 0),

    invoice_status TEXT NOT NULL DEFAULT 'issued'
        CHECK (invoice_status IN ('issued', 'voided')),

    currency TEXT NOT NULL DEFAULT 'PKR'
        CHECK (length(trim(currency)) > 0),

    payment_status_at_issue TEXT NOT NULL
        CHECK (
            payment_status_at_issue IN (
                'unpaid',
                'pending',
                'paid',
                'partially_paid',
                'failed',
                'refunded',
                'partially_refunded'
            )
        ),

    -- Customer snapshot
    customer_name TEXT NOT NULL,
    customer_phone TEXT NOT NULL,
    customer_email TEXT,

    -- Address snapshots stored as JSON
    billing_address_json TEXT
        CHECK (
            billing_address_json IS NULL
            OR json_valid(billing_address_json)
        ),

    shipping_address_json TEXT
        CHECK (
            shipping_address_json IS NULL
            OR json_valid(shipping_address_json)
        ),

    -- Store snapshot
    store_name TEXT NOT NULL,
    store_tagline TEXT,
    store_address TEXT,
    store_city TEXT,
    store_country TEXT,

    store_phone TEXT,
    store_email TEXT,
    tax_registration_number TEXT,

    -- Tax configuration snapshot
    tax_enabled_at_issue INTEGER NOT NULL DEFAULT 0
        CHECK (tax_enabled_at_issue IN (0, 1)),

    tax_rate_at_issue REAL NOT NULL DEFAULT 0
        CHECK (tax_rate_at_issue >= 0 AND tax_rate_at_issue <= 100),

    tax_label_at_issue TEXT NOT NULL DEFAULT 'Tax',

    tax_included_in_prices_at_issue INTEGER NOT NULL DEFAULT 0
        CHECK (tax_included_in_prices_at_issue IN (0, 1)),

    -- Financial snapshots (integer paisa)
    subtotal_paisa INTEGER NOT NULL
        CHECK (subtotal_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (
            discount_paisa >= 0
            AND discount_paisa <= subtotal_paisa
        ),

    shipping_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (shipping_paisa >= 0),

    tax_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (tax_paisa >= 0),

    total_paisa INTEGER NOT NULL
        CHECK (
            total_paisa >= 0
            AND total_paisa =
                subtotal_paisa
                - discount_paisa
                + shipping_paisa
                + tax_paisa
        ),

    issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    -- Supports composite foreign keys from child tables.
    UNIQUE (id, order_id)
);


-- ------------------------------------------------------------
-- 2. INVOICE ITEMS
-- Permanent product and pricing snapshots.
-- ------------------------------------------------------------

CREATE TABLE invoice_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    invoice_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,
    order_item_id INTEGER NOT NULL,

    product_name TEXT NOT NULL
        CHECK (length(trim(product_name)) > 0),

    product_sku TEXT NOT NULL
        CHECK (length(trim(product_sku)) > 0),

    product_description TEXT,
    variant_name TEXT,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    unit_price_paisa INTEGER NOT NULL
        CHECK (unit_price_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (
            discount_paisa >= 0
            AND discount_paisa <= quantity * unit_price_paisa
        ),

    line_total_paisa INTEGER NOT NULL
        CHECK (
            line_total_paisa >= 0
            AND line_total_paisa =
                (quantity * unit_price_paisa) - discount_paisa
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (invoice_id, order_id)
        REFERENCES invoices(id, order_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    FOREIGN KEY (order_item_id, order_id)
        REFERENCES order_items(id, order_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    UNIQUE (invoice_id, order_item_id)
);


-- ------------------------------------------------------------
-- 3. INVOICE CREDIT NOTES
-- Credit notes generated for processed refunds.
-- ------------------------------------------------------------

CREATE TABLE invoice_credit_notes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    invoice_id INTEGER NOT NULL,
    order_id INTEGER NOT NULL,

    payment_id INTEGER NOT NULL,
    refund_id INTEGER NOT NULL UNIQUE,

    credit_note_number TEXT NOT NULL UNIQUE
        CHECK (length(trim(credit_note_number)) > 0),

    credit_note_status TEXT NOT NULL DEFAULT 'issued'
        CHECK (credit_note_status IN ('issued', 'voided')),

    currency TEXT NOT NULL DEFAULT 'PKR'
        CHECK (length(trim(currency)) > 0),

    amount_paisa INTEGER NOT NULL
        CHECK (amount_paisa > 0),

    reason TEXT NOT NULL
        CHECK (length(trim(reason)) > 0),

    issued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Invoice must belong to this order.
    FOREIGN KEY (invoice_id, order_id)
        REFERENCES invoices(id, order_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    -- Payment must belong to this order.
    FOREIGN KEY (payment_id, order_id)
        REFERENCES payments(id, order_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE,

    -- Refund must belong to this payment.
    FOREIGN KEY (refund_id, payment_id)
        REFERENCES refunds(id, payment_id)
        ON DELETE RESTRICT
        ON UPDATE CASCADE
);


-- ------------------------------------------------------------
-- 4. INDEXES
-- ------------------------------------------------------------

CREATE INDEX idx_invoices_order
ON invoices(order_id);

CREATE INDEX idx_invoices_status
ON invoices(invoice_status);

CREATE INDEX idx_invoices_issued_at
ON invoices(issued_at);

CREATE INDEX idx_invoices_customer
ON invoices(order_id, customer_name);

CREATE INDEX idx_invoice_items_invoice
ON invoice_items(invoice_id);

CREATE INDEX idx_invoice_items_order
ON invoice_items(order_id);

CREATE INDEX idx_invoice_items_order_item
ON invoice_items(order_item_id);

CREATE INDEX idx_invoice_credit_notes_invoice
ON invoice_credit_notes(invoice_id);

CREATE INDEX idx_invoice_credit_notes_order
ON invoice_credit_notes(order_id);

CREATE INDEX idx_invoice_credit_notes_payment
ON invoice_credit_notes(payment_id);


-- ============================================================
-- END OF MIGRATION 018
-- ============================================================
