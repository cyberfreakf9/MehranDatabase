
-- ============================================================
-- Migration 005: Orders Management
-- Mehran Autos
-- Part 1: Orders and Order Items
-- ============================================================

-- ============================================================
-- 1. Orders Table
-- ============================================================

CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_number TEXT NOT NULL UNIQUE,

    user_id INTEGER NOT NULL,

    order_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            order_status IN (
                'pending',
                'confirmed',
                'processing',
                'packed',
                'shipped',
                'out_for_delivery',
                'delivered',
                'cancelled',
                'on_hold'
            )
        ),

    payment_status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            payment_status IN (
                'pending',
                'paid',
                'failed',
                'partially_refunded',
                'refunded'
            )
        ),

    payment_method TEXT NOT NULL
        CHECK (
            payment_method IN (
                'cod',
                'bank_transfer',
                'online'
            )
        ),

    currency TEXT NOT NULL DEFAULT 'PKR'
        CHECK (currency = 'PKR'),

    subtotal_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (subtotal_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (discount_paisa >= 0),

    shipping_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (shipping_paisa >= 0),

    tax_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (tax_paisa >= 0),

    total_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (total_paisa >= 0),

    customer_note TEXT,

    admin_note TEXT,

    placed_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    confirmed_at TEXT,

    completed_at TEXT,

    cancelled_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CHECK (
        total_paisa =
        subtotal_paisa - discount_paisa + shipping_paisa + tax_paisa
    ),

    CHECK (discount_paisa <= subtotal_paisa)
);

CREATE INDEX IF NOT EXISTS idx_orders_user
ON orders(user_id);

CREATE INDEX IF NOT EXISTS idx_orders_status
ON orders(order_status);

CREATE INDEX IF NOT EXISTS idx_orders_payment_status
ON orders(payment_status);

CREATE INDEX IF NOT EXISTS idx_orders_placed_at
ON orders(placed_at);


-- ============================================================
-- 2. Order Items Table
-- ============================================================

CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_id INTEGER NOT NULL,

    product_id INTEGER NOT NULL,

    variant_id INTEGER,

    product_name TEXT NOT NULL,

    product_sku TEXT NOT NULL,

    variant_name TEXT,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    unit_price_paisa INTEGER NOT NULL
        CHECK (unit_price_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (discount_paisa >= 0),

    line_total_paisa INTEGER NOT NULL
        CHECK (line_total_paisa >= 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id, product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT,

    CHECK (
        line_total_paisa =
        (quantity * unit_price_paisa) - discount_paisa
    ),

    CHECK (
        discount_paisa <= quantity * unit_price_paisa
    )
);

CREATE INDEX IF NOT EXISTS idx_order_items_order
ON order_items(order_id);

CREATE INDEX IF NOT EXISTS idx_order_items_product
ON order_items(product_id);

CREATE INDEX IF NOT EXISTS idx_order_items_variant
ON order_items(variant_id);

-- ============================================================
-- 3. Order Addresses Table
-- ============================================================

CREATE TABLE IF NOT EXISTS order_addresses (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_id INTEGER NOT NULL,

    address_type TEXT NOT NULL
        CHECK (address_type IN ('billing', 'shipping')),

    full_name TEXT NOT NULL,

    phone TEXT NOT NULL,

    email TEXT,

    address_line_1 TEXT NOT NULL,

    address_line_2 TEXT,

    city TEXT NOT NULL,

    state TEXT,

    postal_code TEXT,

    country TEXT NOT NULL DEFAULT 'Pakistan',

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    UNIQUE (order_id, address_type)
);

CREATE INDEX IF NOT EXISTS idx_order_addresses_order
ON order_addresses(order_id);


-- ============================================================
-- 4. Order Status History Table
-- ============================================================

CREATE TABLE IF NOT EXISTS order_status_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_id INTEGER NOT NULL,

    previous_status TEXT,

    new_status TEXT NOT NULL
        CHECK (
            new_status IN (
                'pending',
                'confirmed',
                'processing',
                'packed',
                'shipped',
                'out_for_delivery',
                'delivered',
                'cancelled',
                'on_hold'
            )
        ),

    note TEXT,

    changed_by INTEGER,

    is_customer_visible INTEGER NOT NULL DEFAULT 1
        CHECK (is_customer_visible IN (0, 1)),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (order_id)
        REFERENCES orders(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (changed_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    CHECK (
        previous_status IS NULL
        OR previous_status IN (
            'pending',
            'confirmed',
            'processing',
            'packed',
            'shipped',
            'out_for_delivery',
            'delivered',
            'cancelled',
            'on_hold'
        )
    )
);

CREATE INDEX IF NOT EXISTS idx_order_history_order
ON order_status_history(order_id);

CREATE INDEX IF NOT EXISTS idx_order_history_created
ON order_status_history(created_at);

CREATE INDEX IF NOT EXISTS idx_order_history_changed_by
ON order_status_history(changed_by);


-- ============================================================
-- End of Migration 005
-- ============================================================
