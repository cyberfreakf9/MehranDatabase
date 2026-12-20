# Migration 021 — Product Comparison and Recently Viewed Products

## 1. Purpose

Add product comparison and recently viewed functionality
to the Mehran Autos ecommerce website.

Both registered customers and guest visitors must be supported.

## 2. Database Tables

This migration creates three tables:

1. product_comparison_lists
2. product_comparison_items
3. recently_viewed_products

## 3. Product Comparison Lists

Table: product_comparison_lists

Responsibilities:

- Maintain a customer's comparison list.
- Support guest comparison lists.
- Associate lists with existing customer accounts or guest sessions.
- Allow guest lists to be merged after login.
- Maintain creation and modification timestamps.

Ownership:

- A list belongs to either a registered customer or a guest.
- It must never belong to both simultaneously.
- Each customer or guest can have only one active comparison list.

## 4. Product Comparison Items

Table: product_comparison_items

Responsibilities:

- Store products added to a comparison list.
- Optionally associate a selected product variant.
- Prevent duplicate products in the same list.
- Record when products were added.
- Allow individual products to be removed.

Rules:

- Maximum four products per comparison list.
- The application enforces the four-product limit.
- Products must reference existing products.
- Variants must belong to the selected product.
- Product information and prices are retrieved from the
  existing product catalog, not duplicated.

## 5. Recently Viewed Products

Table: recently_viewed_products

Responsibilities:

- Track products viewed by registered customers.
- Track products viewed by guest visitors.
- Record the most recent viewing time.
- Track the number of views.
- Update existing records when a product is viewed again.
- Support sorting by most recently viewed.
- Support clearing viewing history.

Ownership:

- Each record belongs to either a customer or a guest.
- A record cannot belong to both simultaneously.
- The same product must not appear more than once
  for the same owner.

## 6. Guest and Customer Support

Guest visitors use a guest_session_hash.

Registered customers use the existing users table.

When a guest logs in:

- Merge guest comparison items into the customer's list.
- Remove duplicate products during merging.
- Enforce the four-product comparison limit.
- Merge recently viewed products.
- Preserve the latest viewing timestamps.
- Avoid duplicate history records.

## 7. Retention and Cleanup

Recently viewed history must support configurable retention.

The application will periodically remove expired records.

The initial retention period will be 90 days.

Customers must also be able to clear their own viewing history.

## 8. Security

- Reuse the existing users and products tables.
- Use foreign keys.
- Never store raw authentication tokens as guest identifiers.
- Validate guest session ownership server-side.
- Customers must only access their own records.
- Prevent unauthorized comparison-list modifications.
- Record administrative actions through existing audit facilities
  where appropriate.

## 9. Performance

Add indexes for:

- Comparison list ownership.
- Comparison items by list.
- Comparison items by product.
- Recently viewed customer ownership.
- Recently viewed guest ownership.
- Recently viewed product.
- Recently viewed timestamps.

## 10. Migration Requirements

Migration file:

database/migrations/021_product_comparison_and_recently_viewed.sql

Test file:

database/test-migration-021.js

Apply file:

database/apply-migration-021.js

Verification file:

database/verify-migration-021.js

## 11. Important Constraints

- A comparison list must have exactly one owner.
- Duplicate products in a comparison list are not allowed.
- Maximum four comparison products per list.
- Recently viewed records must have exactly one owner.
- Duplicate recently viewed products per owner are not allowed.
- View counts must be positive.
- Invalid foreign keys must be rejected.
- Product variants must match their parent products.
- Existing ecommerce records must remain unaffected.