
-- ============================================================
-- Migration 013: Vehicle Compatibility
-- Mehran Autos
-- ============================================================

-- ============================================================
-- 1. VEHICLE MAKES
-- ============================================================

CREATE TABLE vehicle_makes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    slug TEXT NOT NULL UNIQUE
        CHECK (length(trim(slug)) > 0),

    country TEXT,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive', 'archived')),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT uq_vehicle_makes_name UNIQUE (name)
);

-- ============================================================
-- 2. VEHICLE MODELS
-- ============================================================

CREATE TABLE vehicle_models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    make_id INTEGER NOT NULL,

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    slug TEXT NOT NULL
        CHECK (length(trim(slug)) > 0),

    year_start INTEGER
        CHECK (year_start IS NULL OR year_start BETWEEN 1886 AND 2200),

    year_end INTEGER
        CHECK (year_end IS NULL OR year_end BETWEEN 1886 AND 2200),

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive', 'archived')),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_vehicle_models_make
        FOREIGN KEY (make_id)
        REFERENCES vehicle_makes(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_vehicle_models_make_name
        UNIQUE (make_id, name),

    CONSTRAINT uq_vehicle_models_make_slug
        UNIQUE (make_id, slug),

    CONSTRAINT chk_vehicle_models_year_range
        CHECK (
            year_start IS NULL
            OR year_end IS NULL
            OR year_end >= year_start
        )
);

-- ============================================================
-- 3. VEHICLE VARIANTS
-- ============================================================

CREATE TABLE vehicle_variants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    model_id INTEGER NOT NULL,

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    year_start INTEGER
        CHECK (year_start IS NULL OR year_start BETWEEN 1886 AND 2200),

    year_end INTEGER
        CHECK (year_end IS NULL OR year_end BETWEEN 1886 AND 2200),

    engine TEXT,

    engine_code TEXT,

    fuel_type TEXT
        CHECK (
            fuel_type IS NULL
            OR fuel_type IN (
                'petrol',
                'diesel',
                'hybrid',
                'electric',
                'cng',
                'lpg',
                'other'
            )
        ),

    transmission TEXT
        CHECK (
            transmission IS NULL
            OR transmission IN (
                'manual',
                'automatic',
                'cvt',
                'amt',
                'dct',
                'other'
            )
        ),

    body_type TEXT,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive', 'archived')),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_vehicle_variants_model
        FOREIGN KEY (model_id)
        REFERENCES vehicle_models(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_vehicle_variants_model_name
        UNIQUE (model_id, name),

    CONSTRAINT chk_vehicle_variants_year_range
        CHECK (
            year_start IS NULL
            OR year_end IS NULL
            OR year_end >= year_start
        )
);

-- ============================================================
-- 4. PRODUCT VEHICLE COMPATIBILITY
-- ============================================================

CREATE TABLE product_vehicle_compatibility (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    product_id INTEGER NOT NULL,

    variant_id INTEGER NOT NULL,

    year_start INTEGER,

    year_end INTEGER,

    fitment_position TEXT NOT NULL DEFAULT 'universal'
        CHECK (
            fitment_position IN (
                'front',
                'rear',
                'left',
                'right',
                'front_left',
                'front_right',
                'rear_left',
                'rear_right',
                'engine',
                'universal',
                'other'
            )
        ),

    notes TEXT,

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'inactive', 'archived')),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_product_vehicle_compatibility_product
        FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_product_vehicle_compatibility_variant
        FOREIGN KEY (variant_id)
        REFERENCES vehicle_variants(id)
        ON DELETE RESTRICT,

    CONSTRAINT uq_product_vehicle_compatibility
        UNIQUE (
            product_id,
            variant_id,
            year_start,
            year_end,
            fitment_position
        ),

    CONSTRAINT chk_product_vehicle_compatibility_year_range
        CHECK (
            (year_start IS NULL OR year_start BETWEEN 1886 AND 2200)
            AND
            (year_end IS NULL OR year_end BETWEEN 1886 AND 2200)
            AND
            (
                year_start IS NULL
                OR year_end IS NULL
                OR year_end >= year_start
            )
        )
);

-- ============================================================
-- 5. INDEXES
-- ============================================================

CREATE INDEX idx_vehicle_makes_status
    ON vehicle_makes(status);

CREATE INDEX idx_vehicle_models_make_id
    ON vehicle_models(make_id);

CREATE INDEX idx_vehicle_models_status
    ON vehicle_models(status);

CREATE INDEX idx_vehicle_variants_model_id
    ON vehicle_variants(model_id);

CREATE INDEX idx_vehicle_variants_status
    ON vehicle_variants(status);

CREATE INDEX idx_product_vehicle_compatibility_product_id
    ON product_vehicle_compatibility(product_id);

CREATE INDEX idx_product_vehicle_compatibility_variant_id
    ON product_vehicle_compatibility(variant_id);

CREATE INDEX idx_product_vehicle_compatibility_status
    ON product_vehicle_compatibility(status);

-- ============================================================
-- END OF MIGRATION 013
-- ============================================================

-- Prevent duplicate compatibility records,
-- including records where year ranges are NULL.

CREATE UNIQUE INDEX uq_product_vehicle_compatibility_exact
ON product_vehicle_compatibility (
    product_id,
    variant_id,
    COALESCE(year_start, -1),
    COALESCE(year_end, -1),
    fitment_position
);
