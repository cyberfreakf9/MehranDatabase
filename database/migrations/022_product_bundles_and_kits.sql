
-- ============================================================
-- MIGRATION 022
-- PRODUCT BUNDLES AND KITS
-- ============================================================

-- ------------------------------------------------------------
-- 1. PRODUCT BUNDLES
-- One bundle record per parent product.
-- Bundle status is inherited from products.status.
-- Fixed bundle price is stored in products.price_paisa.
-- Configurable bundle price is calculated by the application.
-- ------------------------------------------------------------

CREATE TABLE product_bundles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    product_id INTEGER NOT NULL UNIQUE,

    bundle_type TEXT NOT NULL
        CHECK (bundle_type IN ('fixed', 'configurable')),

    discount_type TEXT,

    discount_value INTEGER,

    coupon_eligible INTEGER NOT NULL DEFAULT 1
        CHECK (coupon_eligible IN (0, 1)),

    package_weight_grams INTEGER,

    package_length_mm INTEGER,

    package_width_mm INTEGER,

    package_height_mm INTEGER,

    use_component_weight INTEGER NOT NULL DEFAULT 1
        CHECK (use_component_weight IN (0, 1)),

    starts_at TEXT,

    ends_at TEXT,

    created_by INTEGER,

    updated_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    CHECK (
        (
            discount_type IS NULL
            AND discount_value IS NULL
        )
        OR
        (
            discount_type = 'percentage'
            AND discount_value IS NOT NULL
            AND discount_value BETWEEN 1 AND 100
        )
        OR
        (
            discount_type = 'fixed'
            AND discount_value IS NOT NULL
            AND discount_value > 0
        )
    ),

    CHECK (
        package_weight_grams IS NULL
        OR package_weight_grams > 0
    ),

    CHECK (
        package_length_mm IS NULL
        OR package_length_mm > 0
    ),

    CHECK (
        package_width_mm IS NULL
        OR package_width_mm > 0
    ),

    CHECK (
        package_height_mm IS NULL
        OR package_height_mm > 0
    ),

    CHECK (
        starts_at IS NULL
        OR ends_at IS NULL
        OR starts_at < ends_at
    )
);

CREATE INDEX idx_product_bundles_type
ON product_bundles(bundle_type);

CREATE INDEX idx_product_bundles_dates
ON product_bundles(starts_at, ends_at);


-- ------------------------------------------------------------
-- 2. FIXED BUNDLE COMPONENTS
-- Components and quantities of fixed bundles.
-- ------------------------------------------------------------

CREATE TABLE product_bundle_components (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    bundle_id INTEGER NOT NULL,

    component_product_id INTEGER NOT NULL,

    component_variant_id INTEGER,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (bundle_id)
        REFERENCES product_bundles(id)
        ON DELETE CASCADE,

    FOREIGN KEY (component_product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (component_variant_id, component_product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_bundle_components_unique
ON product_bundle_components(
    bundle_id,
    component_product_id,
    COALESCE(component_variant_id, 0)
);

CREATE INDEX idx_bundle_components_bundle
ON product_bundle_components(bundle_id);

CREATE INDEX idx_bundle_components_product
ON product_bundle_components(component_product_id);


-- Prevent a bundle from containing itself.

CREATE TRIGGER prevent_bundle_self_component_insert
BEFORE INSERT ON product_bundle_components
WHEN EXISTS (
    SELECT 1
    FROM product_bundles
    WHERE id = NEW.bundle_id
      AND product_id = NEW.component_product_id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'A bundle cannot contain itself'
    );
END;

CREATE TRIGGER prevent_bundle_self_component_update
BEFORE UPDATE ON product_bundle_components
WHEN EXISTS (
    SELECT 1
    FROM product_bundles
    WHERE id = NEW.bundle_id
      AND product_id = NEW.component_product_id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'A bundle cannot contain itself'
    );
END;


-- ------------------------------------------------------------
-- 3. CONFIGURABLE BUNDLE SELECTION GROUPS
-- ------------------------------------------------------------

CREATE TABLE product_bundle_selection_groups (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    bundle_id INTEGER NOT NULL,

    name TEXT NOT NULL,

    description TEXT,

    min_selections INTEGER NOT NULL DEFAULT 0,

    max_selections INTEGER NOT NULL DEFAULT 1,

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (bundle_id)
        REFERENCES product_bundles(id)
        ON DELETE CASCADE,

    CHECK (length(trim(name)) > 0),

    CHECK (min_selections >= 0),

    CHECK (max_selections > 0),

    CHECK (min_selections <= max_selections)
);

CREATE INDEX idx_bundle_selection_groups_bundle
ON product_bundle_selection_groups(bundle_id);


-- ------------------------------------------------------------
-- 4. CONFIGURABLE BUNDLE SELECTION OPTIONS
-- ------------------------------------------------------------

CREATE TABLE product_bundle_selection_options (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    selection_group_id INTEGER NOT NULL,

    component_product_id INTEGER NOT NULL,

    component_variant_id INTEGER,

    quantity INTEGER NOT NULL DEFAULT 1
        CHECK (quantity > 0),

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (selection_group_id)
        REFERENCES product_bundle_selection_groups(id)
        ON DELETE CASCADE,

    FOREIGN KEY (component_product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (component_variant_id, component_product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT
);

CREATE UNIQUE INDEX idx_bundle_selection_options_unique
ON product_bundle_selection_options(
    selection_group_id,
    component_product_id,
    COALESCE(component_variant_id, 0)
);

CREATE INDEX idx_bundle_selection_options_group
ON product_bundle_selection_options(selection_group_id);

CREATE INDEX idx_bundle_selection_options_product
ON product_bundle_selection_options(component_product_id);


-- ------------------------------------------------------------
-- 5. SHOPPING CART BUNDLE COMPONENTS
-- Supports fixed and configurable bundle selections.
-- ------------------------------------------------------------

CREATE TABLE shopping_cart_bundle_components (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    cart_item_id INTEGER NOT NULL,

    selection_group_id INTEGER,

    selection_option_id INTEGER,

    fixed_component_id INTEGER,

    component_product_id INTEGER NOT NULL,

    component_variant_id INTEGER,

    quantity_per_bundle INTEGER NOT NULL
        CHECK (quantity_per_bundle > 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (cart_item_id)
        REFERENCES shopping_cart_items(id)
        ON DELETE CASCADE,

    FOREIGN KEY (selection_group_id)
        REFERENCES product_bundle_selection_groups(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (selection_option_id)
        REFERENCES product_bundle_selection_options(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (fixed_component_id)
        REFERENCES product_bundle_components(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (component_product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (component_variant_id, component_product_id)
        REFERENCES product_variants(id, product_id)
        ON DELETE RESTRICT,

    CHECK (
        (
            selection_option_id IS NOT NULL
            AND fixed_component_id IS NULL
            AND selection_group_id IS NOT NULL
        )
        OR
        (
            selection_option_id IS NULL
            AND fixed_component_id IS NOT NULL
            AND selection_group_id IS NULL
        )
    )
);

CREATE INDEX idx_cart_bundle_components_item
ON shopping_cart_bundle_components(cart_item_id);

CREATE INDEX idx_cart_bundle_components_product
ON shopping_cart_bundle_components(component_product_id);


-- Validate that configurable options belong to the bundle
-- associated with the cart line.

CREATE TRIGGER validate_cart_bundle_component_insert
BEFORE INSERT ON shopping_cart_bundle_components
BEGIN

    SELECT CASE
        WHEN NEW.selection_option_id IS NOT NULL
        AND NOT EXISTS (
            SELECT 1
            FROM shopping_cart_items ci
            JOIN product_bundles pb
                ON pb.product_id = ci.product_id
            JOIN product_bundle_selection_groups sg
                ON sg.bundle_id = pb.id
            JOIN product_bundle_selection_options so
                ON so.selection_group_id = sg.id
            WHERE ci.id = NEW.cart_item_id
              AND sg.id = NEW.selection_group_id
              AND so.id = NEW.selection_option_id
              AND so.component_product_id = NEW.component_product_id
              AND so.component_variant_id IS NEW.component_variant_id
              AND so.quantity = NEW.quantity_per_bundle
        )
        THEN RAISE(
            ABORT,
            'Invalid configurable bundle selection'
        )
    END;

    SELECT CASE
        WHEN NEW.fixed_component_id IS NOT NULL
        AND NOT EXISTS (
            SELECT 1
            FROM shopping_cart_items ci
            JOIN product_bundles pb
                ON pb.product_id = ci.product_id
            JOIN product_bundle_components bc
                ON bc.bundle_id = pb.id
            WHERE ci.id = NEW.cart_item_id
              AND bc.id = NEW.fixed_component_id
              AND bc.component_product_id = NEW.component_product_id
              AND bc.component_variant_id IS NEW.component_variant_id
              AND bc.quantity = NEW.quantity_per_bundle
        )
        THEN RAISE(
            ABORT,
            'Invalid fixed bundle component'
        )
    END;

END;


-- ------------------------------------------------------------
-- 6. SHOPPING CART ITEMS INTEGRATION
-- Preserve ordinary product uniqueness.
-- Bundle configurations use a separate unique index.
-- ------------------------------------------------------------

ALTER TABLE shopping_cart_items
ADD COLUMN bundle_configuration_hash TEXT;

DROP INDEX idx_cart_items_unique_product;

CREATE UNIQUE INDEX idx_cart_items_unique_product
ON shopping_cart_items(
    cart_id,
    product_id,
    COALESCE(variant_id, 0)
)
WHERE bundle_configuration_hash IS NULL;

CREATE UNIQUE INDEX idx_cart_items_unique_bundle
ON shopping_cart_items(
    cart_id,
    product_id,
    bundle_configuration_hash
)
WHERE bundle_configuration_hash IS NOT NULL;


-- A bundle cart line must reference a bundle parent product.
-- Ordinary products cannot use bundle configuration hashes.

CREATE TRIGGER validate_cart_bundle_line_insert
BEFORE INSERT ON shopping_cart_items
BEGIN

    SELECT CASE
        WHEN NEW.bundle_configuration_hash IS NOT NULL
        AND (
            NEW.variant_id IS NOT NULL
            OR NOT EXISTS (
                SELECT 1
                FROM product_bundles
                WHERE product_id = NEW.product_id
            )
        )
        THEN RAISE(
            ABORT,
            'Invalid bundle cart line'
        )
    END;

    SELECT CASE
        WHEN NEW.bundle_configuration_hash IS NULL
        AND EXISTS (
            SELECT 1
            FROM product_bundles
            WHERE product_id = NEW.product_id
        )
        THEN RAISE(
            ABORT,
            'Bundle products require a bundle configuration'
        )
    END;

END;

CREATE TRIGGER validate_cart_bundle_line_update
BEFORE UPDATE OF product_id, variant_id, bundle_configuration_hash
ON shopping_cart_items
BEGIN

    SELECT CASE
        WHEN NEW.bundle_configuration_hash IS NOT NULL
        AND (
            NEW.variant_id IS NOT NULL
            OR NOT EXISTS (
                SELECT 1
                FROM product_bundles
                WHERE product_id = NEW.product_id
            )
        )
        THEN RAISE(
            ABORT,
            'Invalid bundle cart line'
        )
    END;

    SELECT CASE
        WHEN NEW.bundle_configuration_hash IS NULL
        AND EXISTS (
            SELECT 1
            FROM product_bundles
            WHERE product_id = NEW.product_id
        )
        THEN RAISE(
            ABORT,
            'Bundle products require a bundle configuration'
        )
    END;

END;


-- ------------------------------------------------------------
-- 7. ORDER BUNDLE COMPONENTS
-- Permanent historical component snapshots.
-- ------------------------------------------------------------

CREATE TABLE order_bundle_components (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    order_item_id INTEGER NOT NULL,

    component_product_id INTEGER,

    component_variant_id INTEGER,

    component_name TEXT NOT NULL,

    component_sku TEXT,

    component_variant_name TEXT,

    quantity_per_bundle INTEGER NOT NULL
        CHECK (quantity_per_bundle > 0),

    total_component_quantity INTEGER NOT NULL
        CHECK (total_component_quantity > 0),

    original_unit_price_paisa INTEGER NOT NULL
        CHECK (original_unit_price_paisa >= 0),

    allocated_unit_price_paisa INTEGER NOT NULL
        CHECK (allocated_unit_price_paisa >= 0),

    allocated_total_price_paisa INTEGER NOT NULL
        CHECK (allocated_total_price_paisa >= 0),

    selection_group_name TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (order_item_id)
        REFERENCES order_items(id)
        ON DELETE RESTRICT,

    CHECK (length(trim(component_name)) > 0)
);

CREATE UNIQUE INDEX idx_order_bundle_components_id_order_item
ON order_bundle_components(id, order_item_id);

CREATE INDEX idx_order_bundle_components_order_item
ON order_bundle_components(order_item_id);


-- ------------------------------------------------------------
-- 8. PRODUCT BUNDLE REVIEWS
-- Separate review system from ordinary product reviews.
-- ------------------------------------------------------------

CREATE TABLE product_bundle_reviews (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    bundle_id INTEGER NOT NULL,

    user_id INTEGER NOT NULL,

    order_item_id INTEGER,

    rating INTEGER NOT NULL
        CHECK (rating BETWEEN 1 AND 5),

    title TEXT,

    review_text TEXT,

    verification_status TEXT NOT NULL DEFAULT 'unverified'
        CHECK (
            verification_status IN (
                'verified',
                'unverified'
            )
        ),

    status TEXT NOT NULL DEFAULT 'pending'
        CHECK (
            status IN (
                'pending',
                'approved',
                'rejected',
                'hidden'
            )
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    approved_at TEXT,

    approved_by INTEGER,

    deleted_at TEXT,

    FOREIGN KEY (bundle_id)
        REFERENCES product_bundles(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_item_id)
        REFERENCES order_items(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (approved_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    UNIQUE (bundle_id, user_id),

    CHECK (
        status != 'approved'
        OR (
            approved_at IS NOT NULL
            AND approved_by IS NOT NULL
        )
    ),

    CHECK (
        verification_status != 'verified'
        OR order_item_id IS NOT NULL
    )
);

CREATE INDEX idx_bundle_reviews_bundle
ON product_bundle_reviews(bundle_id);

CREATE INDEX idx_bundle_reviews_user
ON product_bundle_reviews(user_id);

CREATE INDEX idx_bundle_reviews_approved
ON product_bundle_reviews(bundle_id, created_at DESC)
WHERE status = 'approved'
AND deleted_at IS NULL;


-- ------------------------------------------------------------
-- 9. PRODUCT BUNDLE REVIEW HELPFUL VOTES
-- ------------------------------------------------------------

CREATE TABLE product_bundle_review_helpful_votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    review_id INTEGER NOT NULL,

    user_id INTEGER NOT NULL,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (review_id)
        REFERENCES product_bundle_reviews(id)
        ON DELETE CASCADE,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE CASCADE,

    UNIQUE (review_id, user_id)
);

CREATE INDEX idx_bundle_review_votes_user
ON product_bundle_review_helpful_votes(user_id);


CREATE TRIGGER prevent_bundle_review_self_vote
BEFORE INSERT ON product_bundle_review_helpful_votes
WHEN EXISTS (
    SELECT 1
    FROM product_bundle_reviews
    WHERE id = NEW.review_id
      AND user_id = NEW.user_id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Customers cannot vote on their own reviews'
    );
END;


CREATE TRIGGER prevent_bundle_vote_on_unpublished_review
BEFORE INSERT ON product_bundle_review_helpful_votes
WHEN NOT EXISTS (
    SELECT 1
    FROM product_bundle_reviews
    WHERE id = NEW.review_id
      AND status = 'approved'
      AND deleted_at IS NULL
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Only approved reviews can receive helpful votes'
    );
END;


-- ------------------------------------------------------------
-- 10. PRODUCT BUNDLE REVIEW EVENTS
-- Immutable moderation history.
-- ------------------------------------------------------------

CREATE TABLE product_bundle_review_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    review_id INTEGER NOT NULL,

    actor_user_id INTEGER,

    event_type TEXT NOT NULL
        CHECK (
            event_type IN (
                'review_submitted',
                'review_edited',
                'review_approved',
                'review_rejected',
                'review_hidden',
                'review_restored',
                'review_deleted'
            )
        ),

    previous_status TEXT,

    new_status TEXT,

    note TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (review_id)
        REFERENCES product_bundle_reviews(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (actor_user_id)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_bundle_review_events_review
ON product_bundle_review_events(review_id, created_at);


CREATE TRIGGER prevent_bundle_review_event_update
BEFORE UPDATE ON product_bundle_review_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Bundle review events are immutable'
    );
END;


CREATE TRIGGER prevent_bundle_review_event_delete
BEFORE DELETE ON product_bundle_review_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Bundle review events cannot be deleted'
    );
END;


-- ------------------------------------------------------------
-- 11. RETURN BUNDLE COMPONENTS
-- Links returned components to the exact original order line.
-- ------------------------------------------------------------

CREATE UNIQUE INDEX idx_return_items_id_order_item
ON return_items(id, order_item_id);

CREATE TABLE return_bundle_components (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    return_item_id INTEGER NOT NULL,

    order_item_id INTEGER NOT NULL,

    order_bundle_component_id INTEGER NOT NULL,

    quantity INTEGER NOT NULL
        CHECK (quantity > 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (return_item_id, order_item_id)
        REFERENCES return_items(id, order_item_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_bundle_component_id, order_item_id)
        REFERENCES order_bundle_components(id, order_item_id)
        ON DELETE RESTRICT
);

CREATE INDEX idx_return_bundle_components_return_item
ON return_bundle_components(return_item_id);

CREATE INDEX idx_return_bundle_components_order_component
ON return_bundle_components(order_bundle_component_id);


-- ------------------------------------------------------------
-- END OF MIGRATION 022
-- PRODUCT BUNDLES AND KITS
-- ------------------------------------------------------------
