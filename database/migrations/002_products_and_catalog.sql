
-- =====================================================
-- Migration 002: Products and Catalog
-- Project: Mehran Autos
-- Database: SQLite
-- =====================================================

-- -----------------------------------------------------
-- 1. BRANDS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS brands (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    slug TEXT NOT NULL UNIQUE,
    logo_path TEXT,
    description TEXT,
    website_url TEXT,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------
-- 2. CATEGORIES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    parent_id INTEGER,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    description TEXT,
    image_path TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
        CHECK (sort_order >= 0),
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,

    FOREIGN KEY (parent_id)
        REFERENCES categories(id)
        ON DELETE RESTRICT
);

-- -----------------------------------------------------
-- 3. PRODUCTS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT NOT NULL UNIQUE,
    sku TEXT NOT NULL UNIQUE,

    brand_id INTEGER,
    barcode TEXT UNIQUE,

    short_description TEXT,
    description TEXT,
    specifications TEXT
        CHECK (
            specifications IS NULL
            OR json_valid(specifications)
        ),

    price_paisa INTEGER NOT NULL
        CHECK (price_paisa >= 0),

    compare_price_paisa INTEGER
        CHECK (
            compare_price_paisa IS NULL
            OR compare_price_paisa >= 0
        ),

    cost_price_paisa INTEGER
        CHECK (
            cost_price_paisa IS NULL
            OR cost_price_paisa >= 0
        ),

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'active', 'archived')),

    is_featured INTEGER NOT NULL DEFAULT 0
        CHECK (is_featured IN (0, 1)),

    is_new INTEGER NOT NULL DEFAULT 0
        CHECK (is_new IN (0, 1)),

    weight_grams INTEGER
        CHECK (
            weight_grams IS NULL
            OR weight_grams >= 0
        ),

    meta_title TEXT,
    meta_description TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    deleted_at TEXT,

    FOREIGN KEY (brand_id)
        REFERENCES brands(id)
        ON DELETE RESTRICT
);

-- -----------------------------------------------------
-- 4. PRODUCT IMAGES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_images (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    image_path TEXT NOT NULL,
    alt_text TEXT,
    sort_order INTEGER NOT NULL DEFAULT 0
        CHECK (sort_order >= 0),
    is_primary INTEGER NOT NULL DEFAULT 0
        CHECK (is_primary IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE CASCADE
);

-- Only one primary image per product
CREATE UNIQUE INDEX IF NOT EXISTS
idx_product_images_one_primary
ON product_images(product_id)
WHERE is_primary = 1;

-- -----------------------------------------------------
-- 5. PRODUCT VARIANTS
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    name TEXT NOT NULL,
    sku TEXT NOT NULL UNIQUE,
    barcode TEXT UNIQUE,
    price_adjustment_paisa INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'archived')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE CASCADE
);

-- -----------------------------------------------------
-- 6. PRODUCT ATTRIBUTES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_attributes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    data_type TEXT NOT NULL DEFAULT 'text'
        CHECK (
            data_type IN ('text', 'number', 'boolean', 'select')
        ),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- -----------------------------------------------------
-- 7. PRODUCT CATEGORIES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_categories (
    product_id INTEGER NOT NULL,
    category_id INTEGER NOT NULL,

    PRIMARY KEY (product_id, category_id),

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE CASCADE,

    FOREIGN KEY (category_id)
        REFERENCES categories(id)
        ON DELETE RESTRICT
);

-- -----------------------------------------------------
-- 8. PRODUCT ATTRIBUTE VALUES
-- -----------------------------------------------------

CREATE TABLE IF NOT EXISTS product_attribute_values (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    attribute_id INTEGER NOT NULL,
    value TEXT NOT NULL,

    UNIQUE (product_id, attribute_id),

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE CASCADE,

    FOREIGN KEY (attribute_id)
        REFERENCES product_attributes(id)
        ON DELETE RESTRICT
);

-- -----------------------------------------------------
-- 9. INDEXES
-- -----------------------------------------------------

CREATE INDEX IF NOT EXISTS idx_products_brand_id
ON products(brand_id);

CREATE INDEX IF NOT EXISTS idx_products_status
ON products(status);

CREATE INDEX IF NOT EXISTS idx_products_created_at
ON products(created_at);

CREATE INDEX IF NOT EXISTS idx_categories_parent_id
ON categories(parent_id);

CREATE INDEX IF NOT EXISTS idx_categories_status
ON categories(status);

CREATE INDEX IF NOT EXISTS idx_product_images_product_id
ON product_images(product_id);

CREATE INDEX IF NOT EXISTS idx_product_variants_product_id
ON product_variants(product_id);

CREATE INDEX IF NOT EXISTS idx_product_categories_category_id
ON product_categories(category_id);

CREATE INDEX IF NOT EXISTS idx_product_attributes_data_type
ON product_attributes(data_type);

CREATE INDEX IF NOT EXISTS idx_product_attribute_values_attribute_id
ON product_attribute_values(attribute_id);

-- =====================================================
-- END OF MIGRATION 002
-- =====================================================
