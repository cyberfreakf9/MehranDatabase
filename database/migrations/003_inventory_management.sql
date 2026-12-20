
-- =====================================================
-- Migration 003: Inventory Management
-- Project: Mehran Autos
-- Database: SQLite
-- =====================================================

-- -----------------------------------------------------
-- 1. INVENTORY
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS inventory (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    product_id INTEGER,
    variant_id INTEGER,

    quantity INTEGER NOT NULL DEFAULT 0
        CHECK (quantity >= 0),

    reserved_quantity INTEGER NOT NULL DEFAULT 0
        CHECK (
            reserved_quantity >= 0
            AND reserved_quantity <= quantity
        ),

    low_stock_threshold INTEGER NOT NULL DEFAULT 5
        CHECK (low_stock_threshold >= 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    -- Every inventory record belongs to either
    -- one product OR one product variant.
    CHECK (
        (product_id IS NOT NULL AND variant_id IS NULL)
        OR
        (product_id IS NULL AND variant_id IS NOT NULL)
    ),

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (variant_id)
        REFERENCES product_variants(id)
        ON DELETE RESTRICT
);

-- One inventory record per base product
CREATE UNIQUE INDEX IF NOT EXISTS
idx_inventory_product_unique
ON inventory(product_id)
WHERE product_id IS NOT NULL;

-- One inventory record per product variant
CREATE UNIQUE INDEX IF NOT EXISTS
idx_inventory_variant_unique
ON inventory(variant_id)
WHERE variant_id IS NOT NULL;

-- -----------------------------------------------------
-- 2. STOCK MOVEMENTS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS stock_movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    inventory_id INTEGER NOT NULL,

    movement_type TEXT NOT NULL
        CHECK (
            movement_type IN (
                'purchase',
                'sale',
                'customer_return',
                'supplier_return',
                'adjustment_in',
                'adjustment_out',
                'reservation',
                'release'
            )
        ),

    quantity_change INTEGER NOT NULL,

    quantity_before INTEGER NOT NULL
        CHECK (quantity_before >= 0),

    quantity_after INTEGER NOT NULL
        CHECK (quantity_after >= 0),

    reference_type TEXT,
    reference_id INTEGER,

    reason TEXT,
    notes TEXT,

    created_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (inventory_id)
        REFERENCES inventory(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CHECK (
        quantity_after = quantity_before + quantity_change
    ),

    CHECK (
        (movement_type IN (
            'purchase',
            'customer_return',
            'adjustment_in'
        ) AND quantity_change > 0)

        OR

        (movement_type IN (
            'sale',
            'supplier_return',
            'adjustment_out'
        ) AND quantity_change < 0)

        OR

        (movement_type IN (
            'reservation',
            'release'
        ) AND quantity_change = 0)
    ),

    CHECK (
        movement_type NOT IN (
            'adjustment_in',
            'adjustment_out'
        )
        OR (
            reason IS NOT NULL
            AND length(trim(reason)) > 0
        )
    )
);

-- -----------------------------------------------------
-- 3. INDEXES
-- -----------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_inventory_product_id
ON inventory(product_id);

CREATE INDEX IF NOT EXISTS idx_inventory_variant_id
ON inventory(variant_id);

CREATE INDEX IF NOT EXISTS idx_stock_movements_inventory_id
ON stock_movements(inventory_id);

CREATE INDEX IF NOT EXISTS idx_stock_movements_type
ON stock_movements(movement_type);

CREATE INDEX IF NOT EXISTS idx_stock_movements_created_at
ON stock_movements(created_at);

CREATE INDEX IF NOT EXISTS idx_stock_movements_reference
ON stock_movements(reference_type, reference_id);

CREATE INDEX IF NOT EXISTS idx_stock_movements_created_by
ON stock_movements(created_by);

-- =====================================================
-- END OF MIGRATION 003
-- =====================================================
