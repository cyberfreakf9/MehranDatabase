
# 16. Discounts and Coupons

## 1. Overview

This module allows administrators to create and manage discount coupons for Mehran Autos.

Customers can enter a coupon code during checkout to receive a discount on eligible merchandise.

The first version supports order-level coupon discounts.

## 2. Coupons Table

Table: `coupons`

Purpose: Store coupon codes and their discount rules.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| code | TEXT | Unique coupon code |
| description | TEXT | Internal description |
| discount_type | TEXT | percentage or fixed |
| discount_value | INTEGER | Percentage or paisa amount |
| max_discount_paisa | INTEGER | Optional percentage discount cap |
| minimum_order_paisa | INTEGER | Minimum eligible merchandise subtotal |
| usage_limit | INTEGER | Optional total usage limit |
| usage_limit_per_customer | INTEGER | Optional customer limit |
| starts_at | TEXT | Coupon start date/time |
| expires_at | TEXT | Coupon expiry date/time |
| status | TEXT | Coupon status |
| created_by | INTEGER | Administrator who created it |
| updated_by | INTEGER | Administrator who last updated it |
| created_at | TEXT | Creation timestamp |
| updated_at | TEXT | Last update timestamp |
| deleted_at | TEXT | Soft deletion timestamp |

Discount types:

- percentage
- fixed

Coupon statuses:

- draft
- active
- inactive
- archived

Rules:

- Coupon codes are case-insensitive.
- Leading and trailing whitespace is removed by application validation.
- Coupon codes must be unique.
- Percentage values must be greater than 0 and no more than 100.
- Fixed discounts must be greater than zero.
- Maximum discount is optional and applies to percentage discounts.
- Minimum order amount is stored in paisa.
- Usage limits are optional.
- A coupon cannot be used before its start date.
- A coupon cannot be used after its expiry date.
- Archived coupons cannot be used.
- Coupons are soft-deleted or archived rather than physically deleted.

## 3. Coupon Usage Table

Table: `coupon_usage`

Purpose: Record coupon usage against customer orders.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| coupon_id | INTEGER | Used coupon |
| order_id | INTEGER | Related order |
| user_id | INTEGER | Customer using coupon |
| discount_paisa | INTEGER | Actual discount granted |
| created_at | TEXT | Usage timestamp |

Rules:

- Each usage belongs to one coupon, one order and one customer.
- A coupon can be used on multiple orders.
- One coupon can be recorded only once per order.
- The actual discount is stored in integer paisa.
- The order and customer relationships must be valid.
- Usage records are retained for historical reporting.
- Usage limits are enforced transactionally during checkout.
- Cancelled or refunded orders do not automatically release coupon usage in the initial version.

## 4. Discount Calculation

All discount calculations happen on the server.

Percentage example:

Eligible merchandise subtotal: Rs. 5,000

Coupon: 10%

Discount: Rs. 500

Fixed example:

Eligible merchandise subtotal: Rs. 5,000

Coupon: Rs. 300 off

Discount: Rs. 300

Maximum discount example:

Eligible merchandise subtotal: Rs. 10,000

Coupon: 20%

Maximum discount: Rs. 1,000

Actual discount: Rs. 1,000

Rules:

- Coupon discount cannot exceed the eligible merchandise subtotal.
- Percentage calculations use integer-safe arithmetic.
- Fixed discounts cannot exceed the eligible merchandise subtotal.
- Shipping charges are excluded.
- Taxes are calculated using the existing checkout tax rules.
- The final coupon discount is recorded in orders.discount_paisa.
- The actual coupon discount is also recorded in coupon_usage.discount_paisa.
- Existing product-level discounts are accounted for before applying the coupon.
- Only one coupon may be applied to an order.

## 5. Coupon Validation

Before applying a coupon, the application must check:

1. Coupon exists.
2. Coupon is active.
3. Coupon is not archived or deleted.
4. Current time is within the validity period.
5. Minimum order amount is satisfied.
6. Total usage limit has not been reached.
7. Customer usage limit has not been reached.
8. Discount value is valid.
9. Order belongs to the authenticated customer.
10. Coupon has not already been applied to that order.

Coupon validation must be repeated during checkout.

## 6. Usage Limits and Concurrency

Coupon usage must be checked and recorded inside a database transaction.

The application must prevent simultaneous checkouts from exceeding the configured usage limits.

The final discount must be recalculated using current database values before the order is confirmed.

## 7. Administrator Management

Administrators with `coupons.manage` permission can:

- Create coupons.
- Edit coupon rules.
- Activate and deactivate coupons.
- Set start and expiry dates.
- Set minimum order amounts.
- Set usage limits.
- View coupon usage.
- View discount totals.
- Archive coupons.

Customers cannot create or modify coupons.

## 8. Security and Data Integrity

- Coupon validation is server-side.
- Browser-submitted discount amounts are never trusted.
- Monetary values use integer paisa.
- Coupon codes are unique without regard to letter case.
- Foreign keys protect coupon, order and customer relationships.
- Usage records preserve historical discount information.
- Soft deletion and archival protect order history.
- Checkout uses database transactions.

## 9. Migration

Migration file:

`database/migrations/016_discounts_and_coupons.sql`

Migration version:

`016_discounts_and_coupons`

Expected new tables:

1. coupons
2. coupon_usage

## 10. Verification Requirements

Migration tests must verify:

- Both tables are created.
- Valid percentage coupons are accepted.
- Valid fixed coupons are accepted.
- Invalid discount types and values are rejected.
- Duplicate coupon codes are rejected case-insensitively.
- Invalid usage limits are rejected.
- Invalid foreign keys are rejected.
- Duplicate coupon usage for the same order is rejected.
- Usage records preserve actual discount amounts.
- Foreign key checks pass.

No coupon records will be seeded initially.
