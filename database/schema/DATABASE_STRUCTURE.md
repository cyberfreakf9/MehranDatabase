
# Mehran Autos — Database Architecture

## 1. Database Information

- Database: SQLite
- Engine: better-sqlite3
- Currency: PKR
- Storage: Local project database
- Foreign Keys: Enabled
- Journal Mode: WAL

## 2. Main Modules

### Users and Authentication
- users
- customer_profiles
- user_sessions
- password_reset_tokens
- roles
- permissions
- role_permissions

### Products and Catalog
- products
- product_images
- product_variants
- product_attributes
- categories
- brands
- product_categories

### Vehicle Compatibility
- vehicle_makes
- vehicle_models
- vehicle_years
- vehicle_variants
- product_compatibility
- customer_vehicles

### Inventory
- warehouses
- inventory
- stock_movements

### Shopping
- carts
- cart_items
- wishlists
- wishlist_items

### Orders
- orders
- order_items
- order_status_history

### Payments and Invoices
- payments
- refunds
- invoices

### Shipping
- customer_addresses
- shipping_methods
- shipments

### Customer Services
- returns
- return_items
- support_tickets
- notifications

### Marketing
- coupons
- coupon_usage
- reviews

### Administration
- audit_logs

## 3. Important Relationships

- One user can have one customer profile.
- One user can have multiple addresses.
- One user can own multiple vehicles.
- One user can have multiple orders.
- One order can contain multiple order items.
- One order can have multiple payment records.
- One order can have multiple status history records.
- One product can have multiple images.
- One product can belong to multiple categories.
- One product can fit multiple vehicle variants.
- One product can have multiple inventory records.
- One user can have multiple wishlist items.

## 4. Business Rules

- Customers can access only their own records.
- Orders retain product and price snapshots.
- Important records use archival rather than permanent deletion.
- Inventory updates must be transaction-safe.
- Payment status is managed separately from order status.
- Prices are stored as integer paisa.
- Foreign key constraints are enforced.
- Database changes are managed through migrations.

## 5. Customer Dashboard

The customer dashboard must support:

- Account overview
- Current orders
- Pending orders
- Processing orders
- Delivered orders
- Cancelled orders
- Complete order history
- Order tracking
- Payment history
- Invoice downloads
- Address management
- Vehicle management
- Wishlist
- Returns and refunds
- Notifications
- Support requests

---

# Migration 024 — Inventory Reservation Workflow

## Purpose

Migration 024 introduces a formal inventory reservation workflow for customer orders.

It ensures that stock is reserved when an order is successfully placed, remains reserved until dispatched or released, and is tracked throughout partial shipments and cancellations.

The migration reuses the existing `inventory` and `stock_movements` tables.

It does not create a separate inventory system.

## Tables Created

1. `stock_reservations`
2. `stock_reservation_items`
3. `stock_reservation_events`

---

## 1. stock_reservations

Stores the overall inventory reservation associated with an order.

### Responsibilities

- One reservation per order.
- Track the overall reservation lifecycle.
- Prevent duplicate reservations for an order.
- Record reservation creation and completion timestamps.
- Preserve reservation history after fulfilment or cancellation.

### Reservation statuses

- `active` — Reservation is active and stock remains reserved.
- `partially_fulfilled` — Some reserved stock has been dispatched.
- `fulfilled` — All reserved stock has been dispatched.
- `partially_released` — Some outstanding stock has been released.
- `released` — All outstanding stock has been released.

A reservation may be partially fulfilled and subsequently partially released. The final status must reflect the quantities dispatched and released.

### Relationships

- References `orders.id`.
- One order has at most one stock reservation.

---

## 2. stock_reservation_items

Stores individual inventory reservations associated with an order.

Each row represents one actual inventory record reserved for an order item or bundle component.

### Responsibilities

- Link reservation to the actual `inventory` record.
- Link reservation to the original `order_items` record.
- Optionally link to `order_bundle_components`.
- Preserve product and variant identity.
- Track originally reserved quantity.
- Track dispatched quantity.
- Track released quantity.
- Prevent dispatching or releasing more than the outstanding reserved quantity.

### Quantity fields

- `reserved_quantity` — Original quantity reserved.
- `dispatched_quantity` — Quantity physically dispatched.
- `released_quantity` — Quantity released without dispatch.

Outstanding reserved quantity:

`reserved_quantity - dispatched_quantity - released_quantity`

The outstanding quantity must never be negative.

### Normal products

For normal order items:

- Use the product and optional variant from `order_items`.
- Resolve the matching inventory record.
- Reserve the ordered quantity.

### Fixed bundles

For fixed bundles:

- Read the purchased component snapshots from `order_bundle_components`.
- Calculate component requirements using the purchased quantity.
- Reserve each component's actual inventory record.

### Configurable bundles

For configurable bundles:

- Use the selected component snapshots stored in `order_bundle_components`.
- Do not read the current bundle configuration when processing an existing order.
- Reserve the exact product and variant purchased.

### Bundle inventory rule

Bundles do not have separate physical inventory.

Only their component products or variants are reserved.

If multiple order lines require the same inventory record, aggregate their required quantities before validating and reserving stock.

### Relationships

- References `stock_reservations.id`.
- References `inventory.id`.
- References `order_items.id`.
- Optionally references `order_bundle_components.id`.
- Product and variant identity must match the referenced inventory record and order snapshot.

---

## 3. stock_reservation_events

Stores an immutable history of reservation activity.

### Event types

- `reservation_created`
- `stock_dispatched`
- `reservation_partially_released`
- `reservation_released`
- `reservation_fulfilled`

### Responsibilities

- Record reservation lifecycle changes.
- Record the relevant reservation item.
- Record quantity changes.
- Preserve reserved inventory counter values before and after the operation.
- Link relevant shipment information when applicable.
- Record the responsible user when available.
- Preserve an audit trail that cannot be edited or deleted.

Events are historical records. Corrections must be represented by new valid operations rather than changing existing events.

---

## Reservation Workflow

### Order placement

1. Validate all normal product and bundle component requirements.
2. Aggregate quantities by inventory record.
3. Check available quantity:

   `available_quantity = quantity - reserved_quantity`

4. Create the order and reservation in one transaction.
5. Increase `inventory.reserved_quantity`.
6. Insert reservation items.
7. Insert reservation events.
8. Commit only if every operation succeeds.

If any operation fails, the entire transaction must roll back.

### Shipment dispatch

1. Validate the shipment and its shipment items.
2. Determine the corresponding reservation items.
3. Validate that the dispatch quantity does not exceed outstanding reserved quantity.
4. Reduce physical inventory quantity.
5. Reduce inventory reserved quantity by the same amount.
6. Insert a `sale` stock movement with a negative physical quantity change.
7. Update reservation item quantities.
8. Insert immutable reservation events.
9. Update the overall reservation status.
10. Commit all changes in one transaction.

Partial shipments leave the remaining quantity reserved.

### Cancellation

1. Identify outstanding reservation quantities.
2. Release only quantities not already dispatched or released.
3. Decrease `inventory.reserved_quantity`.
4. Insert a `release` stock movement with zero physical quantity change.
5. Update reservation item quantities.
6. Insert reservation events.
7. Update reservation status.

Already dispatched stock must never be released again.

### Returns

Returns are not automatic reservation releases.

Inventory is restocked only when:

- The returned quantity has been accepted.
- The return resolution requires restocking.
- The restocking decision is approved.
- The operation is performed transactionally.

The existing `return_items` and `return_bundle_components` tables remain responsible for return details.

Restocking must not be duplicated.

---

## Inventory and Stock Movement Rules

Migration 024 reuses:

- `inventory`
- `stock_movements`

No replacement inventory table will be created.

### Reservation

- Increase `reserved_quantity`.
- Do not change physical `quantity`.
- Record a `reservation` stock movement with zero `quantity_change`.

### Release

- Decrease `reserved_quantity`.
- Do not change physical `quantity`.
- Record a `release` stock movement with zero `quantity_change`.

### Dispatch

- Decrease physical `quantity`.
- Decrease `reserved_quantity` by the same quantity.
- Record a `sale` stock movement with a negative `quantity_change`.

All inventory updates and their corresponding stock movement records must occur in the same database transaction.

---

## Important Integrity Rules

1. One reservation per order.
2. Cart additions do not reserve stock.
3. Available stock must never become negative.
4. Reservation quantities must be positive.
5. Dispatched quantity cannot exceed reserved quantity.
6. Released quantity cannot exceed the remaining reserved quantity.
7. Dispatched plus released quantity cannot exceed originally reserved quantity.
8. A reservation cannot be fulfilled while outstanding quantity remains.
9. A reservation cannot be released twice.
10. Bundle reservations use immutable order component snapshots.
11. Inventory records must match product and variant identity.
12. Concurrent checkout attempts must not oversell inventory.
13. Partial shipments must be supported.
14. Reservation events are immutable.
15. Physical stock movements and reservation counter changes must be transactionally consistent.
16. Returns must not increase stock until approved for restocking.

## Database Design Decisions

- Use integer quantities.
- Reuse the existing inventory records.
- Reuse existing stock movement types.
- Use SQLite transactions for checkout, dispatch, cancellation and restocking.
- Use conditional updates to protect inventory availability.
- Preserve historical order and bundle component identities.
- Do not automatically reserve stock when products are added to carts.
- Do not create a separate bundle inventory balance.
- Do not automatically release stock when an order is partially shipped.

## Migration Scope

Migration 024 creates exactly three new tables:

1. `stock_reservations`
2. `stock_reservation_items`
3. `stock_reservation_events`

It does not modify existing migration history or rewrite existing inventory records.
