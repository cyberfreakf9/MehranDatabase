# Migration 023 – Product Stock & Price Alerts

## 1. Purpose

Allow registered customers to request automatic notifications when:

1. An out-of-stock product or variant becomes available.
2. A product or variant's price decreases.
3. Its price reaches a customer-defined target price.

The system will reuse existing users, products, variants, inventory and notifications infrastructure.

## 2. Database tables

This migration introduces two tables:

- `product_alerts`
- `product_alert_events`

No new notification table is required.

---

## 3. Table: product_alerts

Stores customer alert requests.

### Columns

| Column | Type | Required | Description |
|---|---|---|---|
| id | INTEGER | Yes | Primary key |
| user_id | INTEGER | Yes | Customer who created the alert |
| product_id | INTEGER | Yes | Product being monitored |
| variant_id | INTEGER | No | Optional specific product variant |
| alert_type | TEXT | Yes | `back_in_stock` or `price_drop` |
| baseline_price_paisa | INTEGER | No | Price when the alert was created |
| target_price_paisa | INTEGER | No | Optional customer-defined target price |
| status | TEXT | Yes | Alert status |
| triggered_at | TEXT | No | When the alert triggered |
| expires_at | TEXT | No | Optional expiration |
| created_at | TEXT | Yes | Creation timestamp |
| updated_at | TEXT | Yes | Last update timestamp |

### Status values

- `active`
- `triggered`
- `cancelled`
- `expired`

### Rules

1. Only registered customers can create alerts.
2. The product must exist.
3. If a variant is selected, it must belong to the selected product.
4. A product alert without a variant monitors the product-level inventory or price.
5. A variant alert monitors that particular variant.
6. Stock alerts do not require a baseline or target price.
7. Price alerts require a valid baseline price.
8. Target price is optional.
9. Target price must be positive and lower than the baseline price.
10. Prices are stored as integer paisa.
11. An alert must have a valid alert type and status.
12. Customers can cancel their active alerts.
13. Triggered alerts cannot trigger repeatedly.
14. Expired, cancelled and triggered records remain available for history.
15. Alert creation and status changes must be recorded in the event table.

---

## 4. Table: product_alert_events

Stores the history of alert activity.

### Columns

| Column | Type | Required | Description |
|---|---|---|---|
| id | INTEGER | Yes | Primary key |
| alert_id | INTEGER | Yes | Related alert |
| event_type | TEXT | Yes | Type of event |
| event_data | TEXT | No | Optional JSON details |
| created_at | TEXT | Yes | Event timestamp |

### Event types

- `created`
- `triggered`
- `cancelled`
- `expired`

### Rules

1. Every alert creation generates a `created` event.
2. Every alert trigger generates a `triggered` event.
3. Cancellation generates a `cancelled` event.
4. Expiration generates an `expired` event.
5. Event records are immutable.
6. Event data must contain valid JSON when supplied.
7. Events must reference an existing alert.
8. Deleting an alert must not silently destroy its event history. Prefer restricting deletion and retaining alert records.

---

## 5. Back-in-stock alert behavior

### Customer workflow

1. Customer opens a product that is out of stock.
2. Customer selects the back-in-stock notification option.
3. Customer selects a variant if required.
4. System creates an active alert.
5. System monitors inventory availability.
6. When available stock becomes greater than zero, the alert triggers.
7. The customer receives a notification through the existing notification system.

### Inventory rules

- Use existing inventory records.
- Available quantity means on-hand quantity minus reserved quantity.
- Do not reserve stock for an alert.
- Do not trigger when stock remains unavailable.
- Do not trigger repeatedly for the same alert.
- Use the selected product or variant's inventory.
- Stock checks and alert triggering must be transaction-safe.

---

## 6. Price-drop alert behavior

### Customer workflow

1. Customer opens a product.
2. Customer requests a price-drop alert.
3. System captures the current effective selling price as the baseline.
4. Customer may optionally enter a target price.
5. System monitors price changes.
6. When the qualifying price condition is met, the alert triggers.
7. Customer receives a notification.

### Price rules

**Without a target price:**

Trigger when the effective selling price becomes lower than the baseline price.

**With a target price:**

Trigger when the effective selling price becomes equal to or lower than the target price.

Use the applicable product or variant price and existing sale-price rules.

The backend must determine the effective selling price consistently with the storefront and checkout.

Price checks must not trigger on an unchanged price.

---

## 7. Duplicate alert prevention

Prevent duplicate active alerts for the same:

- Customer
- Product
- Variant
- Alert type

Product-level alerts and variant-level alerts are separate.

A customer may have one active stock alert and one active price alert for the same product/variant.

Once an alert is triggered, cancelled or expired, the customer may create a new alert.

Use SQLite partial unique indexes to enforce active-alert uniqueness.

---

## 8. Notification integration

Reuse Migration 010 notification infrastructure.

When an alert triggers:

1. Update the alert status to `triggered`.
2. Record `triggered_at`.
3. Insert the alert event.
4. Create the customer notification.
5. Ensure the trigger and notification operation is transaction-safe.

Suggested notification messages:

**Back in stock**

"Good news! Your requested product is now available."

**Price drop**

"Good news! The price of a product you're watching has dropped."

The notification should link to the relevant product page.

Do not create a separate notification delivery system.

---

## 9. Customer dashboard

Add a future customer dashboard section named **Product Alerts**.

Customers should be able to:

- View active stock alerts.
- View active price alerts.
- View triggered alerts.
- View cancelled and expired alerts.
- Cancel active alerts.
- See the product and selected variant.
- See the baseline and target price for price alerts.
- See when an alert was triggered.

All customer operations must be restricted to the authenticated customer's own alerts.

---

## 10. Admin functionality

The future admin dashboard should allow authorized staff to:

- View product alerts.
- Filter by alert type.
- Filter by status.
- Search by product.
- Search by customer.
- View alert event history.
- Investigate failed notification processing.

Admin actions must use the existing permission and audit-log infrastructure where appropriate.

---

## 11. Expiration policy

- `expires_at` is optional.
- Alerts without an expiration date remain active until triggered or cancelled.
- Expired alerts must change status to `expired`.
- Expiration must generate an event.
- A scheduled application task can process expired alerts.
- Expiration must not delete historical records.

No automatic expiration period is imposed by this migration.

---

## 12. Security and data integrity

- Never allow customers to access another customer's alerts.
- Validate product and variant relationships.
- Validate target prices on the server.
- Never trust price or inventory values submitted by the browser.
- Use database transactions for alert state changes and notification creation.
- Preserve historical event records.
- Use prepared statements.
- Enforce ownership and permissions in backend code.

---

## 13. Indexes

Create indexes to support:

- Customer alert history.
- Product and variant alert lookup.
- Active stock-alert processing.
- Active price-alert processing.
- Alert event history.
- Active-alert uniqueness.

---

## 14. Existing database integration

Reuse:

- `users`
- `products`
- `product_variants`
- `inventory`
- `notifications`
- `notification_deliveries`
- `notification_events`
- Existing roles and permissions.
- Existing admin audit logs.

Do not duplicate existing functionality.

---

## 15. Migration files

```text
database/
├── schema/
│   └── 23_PRODUCT_STOCK_AND_PRICE_ALERTS.md
├── migrations/
│   └── 023_product_stock_and_price_alerts.sql
├── test-migration-023.js
├── apply-migration-023.js
└── verify-migration-023.js
```

## 16. Acceptance criteria

Migration 023 will be accepted when:

1. Both new tables exist.
2. All columns and constraints are verified.
3. Product and variant relationships are valid.
4. Duplicate active alerts are prevented.
5. Stock and price alert types are validated.
6. Invalid target prices are rejected.
7. Alert events are immutable.
8. Historical alert records are preserved.
9. Notification integration is correctly defined.
10. Foreign-key checks pass.
11. SQLite integrity checks pass.
12. All migration tests pass.

**End of Migration 023 design document.**