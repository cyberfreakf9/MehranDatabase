# Mehran Autos — Products & Catalog Database Design

## 1. Products Table

**Table:** `products`

Stores the main information for every product sold in the store.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key, auto-increment |
| name | TEXT | Required |
| slug | TEXT | Required, unique |
| sku | TEXT | Required, unique |
| brand_id | INTEGER | Nullable, foreign key to brands.id |
| barcode | TEXT | Nullable, unique when provided |
| short_description | TEXT | Nullable |
| description | TEXT | Nullable |
| specifications | TEXT | Nullable, valid JSON |
| price_paisa | INTEGER | Required, minimum 0 |
| compare_price_paisa | INTEGER | Nullable, minimum 0 |
| cost_price_paisa | INTEGER | Nullable, minimum 0 |
| status | TEXT | draft, active, archived |
| is_featured | INTEGER | Default 0 |
| is_new | INTEGER | Default 0 |
| weight_grams | INTEGER | Nullable |
| meta_title | TEXT | Nullable |
| meta_description | TEXT | Nullable |
| created_at | TEXT | Required |
| updated_at | TEXT | Required |
| deleted_at | TEXT | Nullable |

### Rules

- All prices are stored as integer paisa (PKR).
- Example: PKR 1,500 = 150000 paisa.
- SKU must be unique.
- Slugs must be unique.
- Each product can have one optional brand.
- Archived products must not appear in normal storefront listings.
- Do not permanently delete products referenced by historical orders.
- Specifications must contain valid JSON when provided.

## 2. Product Images Table

**Table:** `product_images`

Stores multiple images for each product.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| product_id | INTEGER | Required, foreign key |
| image_path | TEXT | Required |
| alt_text | TEXT | Nullable |
| sort_order | INTEGER | Default 0 |
| is_primary | INTEGER | Default 0 |
| created_at | TEXT | Required |

### Rules

- One product can have multiple images.
- Only one primary image per product.
- Store image files locally.
- Save relative file paths in the database, not image binary data.
- Validate image type and size during upload.

## 3. Product Variants Table

**Table:** `product_variants`

Stores product variations such as size, capacity, packaging or model-specific options.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| product_id | INTEGER | Required, foreign key |
| name | TEXT | Required |
| sku | TEXT | Required, unique |
| barcode | TEXT | Nullable |
| price_adjustment_paisa | INTEGER | Default 0 |
| status | TEXT | active, archived |
| created_at | TEXT | Required |
| updated_at | TEXT | Required |

### Examples

- Engine oil: 1 litre, 3 litres, 4 litres.
- Oil filters: different product versions.
- Car accessories: different sizes or colours.

Each variant should have its own SKU.

## 4. Product Attributes Table

**Table:** `product_attributes`

Stores reusable product characteristics.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| name | TEXT | Required, unique |
| display_name | TEXT | Required |
| data_type | TEXT | text, number, boolean, select |
| created_at | TEXT | Required |

### Examples

- Brand specification
- Viscosity
- Oil type
- Filter type
- Material
- Colour
- Size
- Country of origin

## 5. Categories Table

**Table:** `categories`

Supports hierarchical product categories and subcategories.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| parent_id | INTEGER | Nullable, self-referencing foreign key |
| name | TEXT | Required |
| slug | TEXT | Required, unique |
| description | TEXT | Nullable |
| image_path | TEXT | Nullable |
| sort_order | INTEGER | Default 0 |
| status | TEXT | active, inactive |
| created_at | TEXT | Required |
| updated_at | TEXT | Required |
| deleted_at | TEXT | Nullable |

### Example Category Hierarchy

- Engine Parts
  - Engine Oil
  - Oil Filters
  - Air Filters
- Electrical Parts
  - Batteries
  - Spark Plugs
- Car Accessories
- Car Care Products

## 6. Brands Table

**Table:** `brands`

Stores manufacturers and product brands.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| name | TEXT | Required, unique |
| slug | TEXT | Required, unique |
| logo_path | TEXT | Nullable |
| description | TEXT | Nullable |
| website_url | TEXT | Nullable |
| status | TEXT | active, inactive |
| created_at | TEXT | Required |
| updated_at | TEXT | Required |

### Examples

- Toyota
- Suzuki
- Honda
- Shell
- TotalEnergies
- Mobil
- Bosch
- Denso

## 7. Product Categories Table

**Table:** `product_categories`

Connects products with one or more categories.

| Column | Type | Rules |
|---|---|---|
| product_id | INTEGER | Foreign key to products.id |
| category_id | INTEGER | Foreign key to categories.id |

### Constraints

- Composite primary key: product_id + category_id.
- Prevent duplicate category assignments.
- Deleting a category must not silently delete the product.
- Use archival or restricted deletion when historical records exist.

## 8. Product Attribute Values Table

**Table:** `product_attribute_values`

Stores the actual values of product attributes.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| product_id | INTEGER | Required, foreign key |
| attribute_id | INTEGER | Required, foreign key |
| value | TEXT | Required |

### Constraints

- A product can have multiple attributes.
- An attribute can be used by multiple products.
- Prevent duplicate attribute assignments for the same product.
- Use a unique constraint on product_id + attribute_id.

### Examples

| Product | Attribute | Value |
|---|---|---|
| Engine Oil | Viscosity | 10W-40 |
| Engine Oil | Oil Type | Fully Synthetic |
| Air Filter | Material | Paper |
| Battery | Voltage | 12V |

## 9. Product Relationships

- One product can have multiple images.
- One product can have multiple variants.
- One product belongs to one optional brand.
- One product can belong to multiple categories.
- One category can have multiple subcategories.
- One product can have multiple attribute values.
- Product records must remain available for historical order references.
- Product variants must have unique SKUs.

## 10. Inventory Preparation

Product catalog and stock management must remain separate.

- Product price belongs in the products table.
- Stock quantity belongs in the inventory module.
- Stock changes must be recorded in stock movements.
- Product variants will eventually support separate stock records.

## 11. Storefront Requirements

The catalog must support:

- Product listing and search.
- Category and subcategory navigation.
- Brand filtering.
- Product images and galleries.
- Product variants.
- Price sorting and filtering.
- Featured products.
- New arrivals.
- Product descriptions and specifications.
- SEO-friendly product URLs.
- Product status management.
- Admin create, edit and archive operations.