
# Migration 022 — Product Bundles and Kits

## 1. Purpose

Add fixed and configurable product bundles to Mehran Autos.

Bundles use existing product records as their parent storefront listings. This preserves compatibility with the existing product catalog, shopping cart, orders, invoices, shipping and returns.

A bundle does not have independent inventory. Its stock is calculated and managed using its actual component products and variants.

## 2. Architecture

Every bundle must have:

- One parent record in `products`.
- One corresponding record in `product_bundles`.
- Its own unique product SKU and slug.
- Its own bundle name, description and storefront information.
- Components or configurable selection groups.
- Optional vehicle compatibility through the existing `product_vehicle_compatibility` table.

A product without a corresponding `product_bundles` record remains an ordinary product.

Bundle parent products must not have independent inventory records or be sold as ordinary standalone products.

## 3. Bundle types

### 3.1 Fixed bundle

An administrator defines all components and quantities.

Customers purchase the complete package.

The administrator sets the final bundle selling price.

### 3.2 Configurable bundle

An administrator creates selection groups.

Each group defines:

- Group name.
- Group description.
- Minimum selections.
- Maximum selections.
- Required or optional status through minimum selection rules.
- Quantity required for each selected option.
- Eligible products and variants.

Customers select eligible components before adding the bundle to their cart.

The application must validate all selections on the server.

## 4. Database tables


### 4.1 product_bundles

One record per bundle parent product.

Proposed columns:

- id INTEGER PRIMARY KEY
- product_id INTEGER NOT NULL UNIQUE
- bundle_type TEXT NOT NULL
- discount_type TEXT
- discount_value INTEGER
- coupon_eligible INTEGER NOT NULL DEFAULT 1
- package_weight_grams INTEGER
- package_length_mm INTEGER
- package_width_mm INTEGER
- package_height_mm INTEGER
- use_component_weight INTEGER NOT NULL DEFAULT 1
- starts_at TEXT
- ends_at TEXT
- created_by INTEGER
- updated_by INTEGER
- created_at TEXT NOT NULL
- updated_at TEXT NOT NULL

Constraints:

- product_id references products(id).
- bundle_type accepts fixed or configurable.
- Fixed bundle selling price is stored only in the parent products.price_paisa column. This is the authoritative price used by the existing product cart and order pipeline.
- Configurable bundle selling price is calculated from selected component prices and the optional bundle discount. The parent products.price_paisa must not be used as the final configurable bundle price.
- discount_type accepts percentage or fixed amount when a discount is configured.
- Percentage discounts must be between 1 and 100.
- Fixed discounts must be positive and cannot exceed the calculated original bundle price.
- discount_type and discount_value must either both be NULL or both be supplied.
- coupon_eligible accepts 0 or 1.
- Package measurements must be positive when supplied.
- starts_at must precede ends_at when both exist.
- A bundle must be active and within its availability dates to be purchased.
- Bundle status is taken from the parent products.status column. Do not maintain a second independent status.

### 4.2 product_bundle_components

Defines the required components of fixed bundles.

Proposed columns:

- id INTEGER PRIMARY KEY
- bundle_id INTEGER NOT NULL
- component_product_id INTEGER NOT NULL
- component_variant_id INTEGER
- quantity INTEGER NOT NULL
- sort_order INTEGER NOT NULL DEFAULT 0
- created_at TEXT NOT NULL

Constraints:

- bundle_id references product_bundles(id).
- component_product_id references products(id).
- component_variant_id and component_product_id use a composite foreign key to ensure the variant belongs to that product.
- quantity must be greater than zero.
- Prevent duplicate component product/variant combinations within one fixed bundle, including components without a variant.
- A bundle cannot contain itself.
- Fixed bundles must have at least one component before publication.

### 4.3 product_bundle_selection_groups

Defines configurable bundle groups.

Proposed columns:

- id INTEGER PRIMARY KEY
- bundle_id INTEGER NOT NULL
- name TEXT NOT NULL
- description TEXT
- min_selections INTEGER NOT NULL DEFAULT 0
- max_selections INTEGER NOT NULL DEFAULT 1
- sort_order INTEGER NOT NULL DEFAULT 0
- created_at TEXT NOT NULL
- updated_at TEXT NOT NULL

Constraints:

- bundle_id references product_bundles(id).
- min_selections must be nonnegative.
- max_selections must be greater than zero.
- min_selections cannot exceed max_selections.
- Group limits are enforced by the application during configuration and checkout.
- Configurable bundles must have at least one valid selection group before publication.

### 4.4 product_bundle_selection_options

Defines products and variants allowed in each configurable group.

Proposed columns:

- id INTEGER PRIMARY KEY
- selection_group_id INTEGER NOT NULL
- component_product_id INTEGER NOT NULL
- component_variant_id INTEGER
- quantity INTEGER NOT NULL DEFAULT 1
- sort_order INTEGER NOT NULL DEFAULT 0
- created_at TEXT NOT NULL

Constraints:

- selection_group_id references product_bundle_selection_groups(id).
- component_product_id references products(id).
- Composite variant/product foreign key validates variant ownership.
- quantity must be greater than zero.
- Prevent duplicate product/variant options within one group, including options without a variant.
- Bundle parent products cannot be selected as their own components.

### 4.5 shopping_cart_bundle_components

Stores the component configuration for each bundle cart line, including fixed and configurable bundles.

Proposed columns:

- id INTEGER PRIMARY KEY
- cart_item_id INTEGER NOT NULL
- selection_group_id INTEGER
- selection_option_id INTEGER
- fixed_component_id INTEGER
- component_product_id INTEGER NOT NULL
- component_variant_id INTEGER
- quantity_per_bundle INTEGER NOT NULL
- created_at TEXT NOT NULL

Constraints:

- cart_item_id references shopping_cart_items(id).
- selection_group_id references product_bundle_selection_groups(id) when applicable.
- selection_option_id references product_bundle_selection_options(id) when applicable.
- fixed_component_id references product_bundle_components(id) when applicable.
- Exactly one component source must be supplied:
  - A configurable selection option, or
  - A fixed bundle component.
- For configurable selections, selection_group_id must be supplied.
- For fixed components, selection_group_id and selection_option_id must be NULL.
- Component product and optional variant must be valid.
- quantity_per_bundle must be greater than zero.
- The application validates that the selected component belongs to the bundle associated with the cart line.
- The application validates selection group limits and option eligibility.
- Component details and configuration must be revalidated at checkout.
- Fixed components are copied into the cart when the fixed bundle is added.
- Configurable selections are copied into the cart when the customer completes configuration.

### 4.6 shopping_cart_items integration

The existing shopping_cart_items table must be extended with:

- bundle_configuration_hash TEXT

Purpose:

- Distinguish different configurations of the same bundle in one cart.
- Allow identical bundle configurations to merge into one cart line.
- Preserve existing ordinary product cart behavior.

Existing uniqueness rule:

```sql
CREATE UNIQUE INDEX idx_cart_items_unique_product
ON shopping_cart_items(
    cart_id,
    product_id,
    COALESCE(variant_id, 0)
);
```

Migration 022 must replace this index with two partial unique indexes.

Ordinary cart line uniqueness:

```sql
CREATE UNIQUE INDEX idx_cart_items_unique_product
ON shopping_cart_items(
    cart_id,
    product_id,
    COALESCE(variant_id, 0)
)
WHERE bundle_configuration_hash IS NULL;
```

Bundle configuration uniqueness:

```sql
CREATE UNIQUE INDEX idx_cart_items_unique_bundle
ON shopping_cart_items(
    cart_id,
    product_id,
    bundle_configuration_hash
)
WHERE bundle_configuration_hash IS NOT NULL;
```

Rules:

- Ordinary cart lines with bundle_configuration_hash IS NULL retain their existing uniqueness behavior.
- Bundle cart lines use their configuration hash to distinguish configurations.
- Identical bundle configurations in the same cart can merge.
- Different configurations of the same bundle must remain separate cart lines.
- The existing nonunique cart and product lookup indexes remain unchanged.
- Existing cart rows receive NULL for the new column and remain ordinary cart lines.

The application generates a deterministic hash from the normalized bundle configuration. The server must validate the actual selections independently and must never trust the hash as proof of a valid configuration.

### 4.7 order_bundle_components

Stores permanent component snapshots for each bundle order line.

Proposed columns:

- id INTEGER PRIMARY KEY
- order_item_id INTEGER NOT NULL
- component_product_id INTEGER
- component_variant_id INTEGER
- component_name TEXT NOT NULL
- component_sku TEXT
- component_variant_name TEXT
- quantity_per_bundle INTEGER NOT NULL
- total_component_quantity INTEGER NOT NULL
- original_unit_price_paisa INTEGER NOT NULL
- allocated_unit_price_paisa INTEGER NOT NULL
- allocated_total_price_paisa INTEGER NOT NULL
- selection_group_name TEXT
- created_at TEXT NOT NULL

Constraints:

- order_item_id references order_items(id).
- Add a unique composite index on (id, order_item_id) to support exact return relationships.
- Snapshot text and price values remain available even if the original product or variant is archived or deleted.
- Component product and variant IDs are historical references and should not prevent preserving snapshots.
- quantity values must be positive.
- Monetary values must be nonnegative.
- Allocated component totals for an order line must equal the final bundle line amount after discounts.
- Historical component snapshots must not be recalculated from current catalog prices.

The application must distinguish the original product quantity from the quantity multiplied by the number of bundles purchased.

### 4.8 product_bundle_reviews

Separate customer reviews for bundles.

Proposed columns:

- id INTEGER PRIMARY KEY
- bundle_id INTEGER NOT NULL
- user_id INTEGER NOT NULL
- order_item_id INTEGER
- rating INTEGER NOT NULL
- title TEXT
- review_text TEXT
- verification_status TEXT NOT NULL DEFAULT 'unverified'
- status TEXT NOT NULL DEFAULT 'pending'
- created_at TEXT NOT NULL
- updated_at TEXT NOT NULL
- approved_at TEXT
- approved_by INTEGER
- deleted_at TEXT

Constraints:

- bundle_id references product_bundles(id).
- user_id references users(id).
- order_item_id references order_items(id) when supplied.
- approved_by references users(id) when supplied.
- rating must be between 1 and 5.
- verification_status accepts verified or unverified.
- status accepts pending, approved, rejected or hidden.
- An approved review requires approved_at and approved_by.
- Verified purchase status must be established by the application using actual delivered bundle order records.
- Only approved and nondeleted reviews contribute to bundle rating averages.
- One review per customer per bundle unless a later policy explicitly allows multiple reviews.

### 4.9 product_bundle_review_helpful_votes

Proposed columns:

- id INTEGER PRIMARY KEY
- review_id INTEGER NOT NULL
- user_id INTEGER NOT NULL
- created_at TEXT NOT NULL

Constraints:

- review_id references product_bundle_reviews(id).
- user_id references users(id).
- One helpful vote per user per review.
- Customers cannot vote on their own reviews.
- Only approved, nondeleted reviews accept votes.
- Use database triggers for self-vote prevention and unpublished-review prevention, following the existing review system.

### 4.10 product_bundle_review_events

Stores immutable bundle review moderation events.

Proposed columns:

- id INTEGER PRIMARY KEY
- review_id INTEGER NOT NULL
- actor_user_id INTEGER
- event_type TEXT NOT NULL
- previous_status TEXT
- new_status TEXT
- note TEXT
- created_at TEXT NOT NULL

Constraints:

- review_id references product_bundle_reviews(id).
- actor_user_id references users(id) when supplied.
- Event records cannot be edited or deleted.
- Use immutable event triggers matching the existing review_events pattern.

### 4.11 return_bundle_components

Links returned bundle components to the exact component and order line.

Proposed columns:

- id INTEGER PRIMARY KEY
- return_item_id INTEGER NOT NULL
- order_item_id INTEGER NOT NULL
- order_bundle_component_id INTEGER NOT NULL
- quantity INTEGER NOT NULL
- created_at TEXT NOT NULL

Constraints:

- return_item_id references return_items(id).
- order_item_id identifies the original bundle order line.
- order_bundle_component_id references order_bundle_components(id).
- Add a unique index on return_items(id, order_item_id).
- Add a unique index on order_bundle_components(id, order_item_id).
- Use composite foreign keys:
  - (return_item_id, order_item_id) references return_items(id, order_item_id).
  - (order_bundle_component_id, order_item_id) references order_bundle_components(id, order_item_id).
- quantity must be greater than zero.
- Cumulative accepted return quantity cannot exceed the ordered component quantity.
- Stock is restored only after the return is accepted and eligible for restocking.
- Refund calculations use the saved component allocation, not current prices.

## 5. Product catalog integration

Bundle parent listings reuse:

- products
- product_images
- categories
- product_categories
- product_vehicle_compatibility

The application must distinguish bundle products using the existence of a product_bundles record.

A dedicated Bundles & Kits category should be available through the existing category system.

Bundle product records must not receive ordinary inventory records.

Existing product storefront functionality must remain unchanged for non-bundle products.

## 6. Pricing and component allocation

### Fixed bundles

- Administrator defines the package selling price.
- The authoritative fixed bundle selling price is stored in products.price_paisa.
- product_bundles.bundle_price_paisa must not become a conflicting second source of truth.
- Component selling prices are captured for allocation.
- Any bundle-level discount is applied before checkout.
- products.compare_price_paisa may be used for the displayed regular/comparison price when appropriate.

### Configurable bundles

- Sum the selected component prices.
- Apply an optional bundle discount.
- Revalidate component prices during checkout.
- The final calculated bundle price is used for the cart and order snapshot.
- The parent product price must not be trusted as the configurable bundle's final price.

### Component price allocation

1. Calculate each component's proportional share using its original individual selling price.
2. Allocate the final discounted bundle amount proportionally.
3. Use integer paisa calculations.
4. Apply any rounding remainder deterministically to a component.
5. Ensure allocated component totals exactly equal the final bundle line amount.

### Coupons

- Existing coupon rules remain in effect.
- Only one coupon per order.
- No coupon stacking.
- Bundle coupon eligibility is controlled by product_bundles.coupon_eligible.
- Checkout validates coupon eligibility and minimum order requirements.
- Save final discounted amounts in order snapshots.
- Bundle discounts are applied before coupon discounts.
- Existing order discount accounting must be preserved and reconciled so that discounts are never applied twice.

## 7. Inventory and stock reservation

Adding a bundle to a cart does not reserve stock.

At checkout:

1. Validate bundle status and availability dates.
2. Validate component selections.
3. Combine repeated product/variant components across selection groups.
4. Multiply component quantities by bundle quantity.
5. Check available stock for each actual product/variant.
6. Reserve component stock using existing inventory rules.
7. Create the order and component snapshots in the same transaction.

If any component is unavailable, the entire order operation must fail safely.

Cancellation and expiry release component reservations through existing reservation rules.

Actual stock deductions and stock movements must reference component products or variants, never the bundle parent.

## 8. Cart behavior

- One bundle is represented by one existing shopping_cart_items record.
- Fixed bundle components and configurable selections are stored in shopping_cart_bundle_components.
- Multiple bundle lines are allowed in one cart.
- Different configurations may be stored as separate cart lines.
- Identical configurations may merge into one cart line.
- Revalidate component availability and pricing during checkout.
- If a component becomes unavailable, retain the cart line and identify the unavailable component.
- Never silently substitute another component.
- Configurable customers may update their selections.
- Fixed bundle configurations can only change through an administrator's bundle update and must be revalidated.

## 9. Orders, invoices and shipping

A bundle is one order_items line.

Its components are stored in order_bundle_components.

Existing invoice generation must include:

- Bundle name and SKU.
- Bundle quantity and final price.
- Component names and quantities.
- Component allocations for refunds and returns.

Shipping weight:

- Calculate from component weights when practical.
- Allow manual package weight and dimension overrides.
- Use final package measurements for shipping calculations.
- Do not invent component weights when missing.

## 10. Returns and refunds

Support:

- Full bundle returns.
- Individual component returns.
- Multiple component returns where permitted by existing return rules.

Use the existing return request, return event and refund infrastructure.

Return quantities must be checked against previous accepted returns.

The database must ensure that each returned bundle component belongs to the exact order line associated with the return item.

Stock is restored only after acceptance and when the returned component is approved for restocking.

Refund calculations use historical component allocations.

## 11. Vehicle compatibility

Use the existing product_vehicle_compatibility table with the bundle parent product.

No compatibility records means unrestricted compatibility.

Do not make vehicle compatibility mandatory.

## 12. Availability and editing

Bundle statuses use draft, active and archived through the existing products.status field.

Optional start and end dates restrict purchase availability.

Administrators may edit bundle details and components.

Changes apply only to future purchases.

Existing cart configurations must be revalidated.

Existing orders, invoices, refunds and returns must remain unchanged.

Archived bundles remain accessible in historical records.

## 13. Storefront requirements

Create a dedicated Bundles & Kits storefront section.

Bundle detail pages display:

- Name and unique SKU.
- Description and specifications.
- Product images and gallery.
- Regular and bundle selling price.
- Fixed component list or configurable selection groups.
- Component quantities.
- Vehicle compatibility when configured.
- Availability and component stock status.
- SEO title and description.
- Bundle rating and review count.

## 14. Security and application validation

All bundle operations must be server-validated.

- Verify cart ownership.
- Verify selection group and option membership.
- Verify fixed component membership.
- Verify component product and variant relationships.
- Verify bundle status and availability.
- Verify inventory availability.
- Verify coupon eligibility.
- Verify review ownership and purchase history.
- Verify return eligibility and quantities.
- Never trust client-provided prices or discounts.
- Never trust client-provided configuration hashes.
- Use transactions for checkout, reservations, order creation and refunds.

## 15. Migration and testing requirements

Before applying migration 022:

- Create a database backup.
- Verify all parent tables and foreign keys.
- Test the SQL using an in-memory database.
- Verify all constraints and indexes.
- Run SQLite foreign_key_check.
- Run SQLite integrity_check.

Test at minimum:

1. Fixed bundle creation.
2. Configurable bundle creation.
3. Invalid bundle types rejected.
4. Invalid pricing rejected.
5. Duplicate components rejected, including NULL variants.
6. Invalid product/variant combinations rejected.
7. Invalid selection group limits rejected.
8. Bundle parent cannot be its own component.
9. Cart ownership and configuration validation.
10. Multiple bundles in one cart.
11. Multiple configurations of the same bundle in one cart.
12. Identical configurations merge correctly.
13. Ordinary product cart uniqueness remains unchanged.
14. Component quantity multiplication.
15. Duplicate components across groups combined.
16. Insufficient component stock rejected safely.
17. Component reservations and releases.
18. Correct proportional price allocation.
19. Rounding remainder handled correctly.
20. Coupon eligibility.
21. Historical order snapshots.
22. Invoice component details.
23. Full bundle returns.
24. Individual component returns.
25. Return/order-line mismatch rejected.
26. Refund allocation.
27. Review moderation and helpful votes.
28. Verified purchase validation.
29. Vehicle compatibility.
30. Availability dates and archived bundles.
31. Existing ordinary products remain unaffected.
32. Foreign-key and database integrity checks.

## 16. Implementation status

Migration 022 design only.

No SQL has been applied.

Next implementation stages:

1. Review and approve this design.
2. Inspect exact existing table definitions, indexes and triggers.
3. Write migration SQL.
4. Write migration tests.
5. Run tests and correct any failures.
6. Write apply and verification scripts.
7. Back up and apply migration.
8. Verify database integrity.
