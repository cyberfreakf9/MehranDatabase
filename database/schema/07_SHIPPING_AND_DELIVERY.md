# 07 — Shipping & Delivery Management

## 1. Overview

The Shipping & Delivery Management module manages delivery methods, courier companies, shipments, tracking numbers, delivery charges, and shipment tracking history.

It integrates with the existing:
- `orders`
- `order_items`
- `order_addresses`
- `users`

### Main objectives

- Offer multiple shipping methods.
- Manage courier companies.
- Create one or multiple shipments for an order.
- Support partial shipments.
- Store courier tracking numbers.
- Maintain shipment tracking history.
- Allow customers to track their orders.
- Allow administrators to manage shipments and delivery status.
- Preserve historical shipping information.

## 2. Database Tables

This module introduces five tables:

1. `shipping_methods`
2. `courier_companies`
3. `shipments`
4. `shipment_items`
5. `shipment_events`

## 3. Shipping Methods Table

Table: `shipping_methods`

Stores the delivery options available to customers.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| name | TEXT | Shipping method name |
| code | TEXT | Unique method code |
| description | TEXT | Method description |
| delivery_type | TEXT | standard, express, same_day, store_pickup |
| base_cost_paisa | INTEGER | Base delivery charge in paisa |
| estimated_min_days | INTEGER | Minimum estimated delivery days |
| estimated_max_days | INTEGER | Maximum estimated delivery days |
| is_active | INTEGER | Whether the method is available |
| created_at | TEXT | Creation timestamp |
| updated_at | TEXT | Last update timestamp |
| archived_at | TEXT | Archive timestamp |

### Business Rules

- Shipping method codes must be unique.
- Delivery charges cannot be negative.
- Estimated delivery days cannot be negative.
- Maximum estimated days must be greater than or equal to minimum estimated days.
- Only active shipping methods can be selected for new orders.
- Existing orders and shipments must retain their historical shipping details.
- Do not delete shipping methods referenced by existing shipments. Archive them instead.

## 4. Courier Companies Table

Table: `courier_companies`

Stores information about delivery companies.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| name | TEXT | Courier company name |
| code | TEXT | Unique courier code |
| contact_phone | TEXT | Courier contact number |
| contact_email | TEXT | Courier contact email |
| website_url | TEXT | Courier website |
| tracking_url_template | TEXT | Tracking URL template |
| is_active | INTEGER | Active/inactive status |
| created_at | TEXT | Creation timestamp |
| updated_at | TEXT | Last update timestamp |
| archived_at | TEXT | Archive timestamp |

### Business Rules

- Courier company codes must be unique.
- Courier contact information is optional.
- Tracking URL templates may contain a tracking-number placeholder.
- Only active courier companies should be available for new shipment assignments.
- Existing shipment records must remain available if a courier company is archived.
- Do not automatically assume a courier's tracking API is available. API integration can be added separately.

## 5. Shipments Table

Table: `shipments`

Stores shipment information associated with customer orders.

One order can have multiple shipments.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| order_id | INTEGER | Foreign key to orders |
| shipping_method_id | INTEGER | Foreign key to shipping_methods |
| courier_company_id | INTEGER | Foreign key to courier_companies, nullable |
| shipment_reference | TEXT | Unique internal shipment reference |
| tracking_number | TEXT | Courier tracking number, nullable |
| shipment_status | TEXT | Current shipment status |
| shipping_cost_paisa | INTEGER | Actual shipment cost in paisa |
| shipped_at | TEXT | Dispatch timestamp |
| estimated_delivery_at | TEXT | Estimated delivery timestamp |
| delivered_at | TEXT | Actual delivery timestamp |
| delivery_notes | TEXT | Delivery notes |
| created_by | INTEGER | User who created shipment |
| created_at | TEXT | Creation timestamp |
| updated_at | TEXT | Last update timestamp |
| archived_at | TEXT | Archive timestamp |

### Shipment Status Values

- pending
- preparing
- packed
- dispatched
- in_transit
- out_for_delivery
- delivered
- delivery_failed
- returned
- cancelled

### Business Rules

- Every shipment must belong to an existing order.
- Every shipment must have a unique internal reference.
- Shipping cost cannot be negative.
- Courier company assignment is optional for pickup or manually managed deliveries.
- Tracking number is optional until assigned by the courier.
- Shipment status changes must be recorded in `shipment_events`.
- Delivered shipments must record their delivery timestamp.
- Cancelled or delivered shipments must not be casually reopened.
- Shipment records must be preserved for historical order tracking.
- The order's overall status must be updated by application logic based on all its shipments, not simply by changing one shipment.

## 6. Shipment Items Table

Table: `shipment_items`

Connects order items to their shipments.

Supports partial shipments and multiple parcels for one order.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| shipment_id | INTEGER | Foreign key to shipments |
| order_item_id | INTEGER | Foreign key to order_items |
| quantity | INTEGER | Quantity included in this shipment |
| created_at | TEXT | Creation timestamp |

### Business Rules

- Every shipment item must reference an existing shipment and order item.
- Quantity must be greater than zero.
- A shipment must contain at least one shipment item before dispatch.
- The referenced order item must belong to the same order as the shipment.
- A single order item may be split across multiple shipments.
- The total quantity shipped across all shipments must never exceed the ordered quantity.
- These cross-table rules must be enforced inside application transactions.
- Prevent accidental duplicate entries for the same order item within one shipment.

## 7. Shipment Events Table

Table: `shipment_events`

Stores shipment tracking history.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| shipment_id | INTEGER | Foreign key to shipments |
| event_type | TEXT | Tracking event type |
| status | TEXT | Shipment status at the time |
| description | TEXT | Tracking description |
| location | TEXT | Tracking location, nullable |
| performed_by | INTEGER | User who recorded event, nullable |
| event_time | TEXT | Time the event occurred |
| created_at | TEXT | Record creation timestamp |

### Event Types

- shipment_created
- shipment_preparing
- shipment_packed
- shipment_dispatched
- shipment_in_transit
- shipment_out_for_delivery
- shipment_delivered
- shipment_delivery_failed
- shipment_returned
- shipment_cancelled
- tracking_updated
- delivery_note_added

### Business Rules

- Every event must belong to an existing shipment.
- Event history must be append-only.
- Normal application operations must not update or delete existing tracking events.
- Every shipment status change must create a corresponding event.
- External courier tracking events must be validated before insertion.
- Event timestamps should preserve the actual event time.
- Tracking metadata must not contain sensitive customer information.

## 8. Customer Dashboard Requirements

Customers should be able to:

- View shipment status for each order.
- See courier company details.
- See tracking numbers.
- Open courier tracking pages when available.
- View dispatch and estimated delivery dates.
- View delivered dates.
- See shipment tracking history in chronological order.
- Track separate shipments belonging to the same order.
- See delivery failure or return information where applicable.

Customers must only access shipments belonging to their own orders.

All ownership checks must happen server-side.

## 9. Admin Dashboard Requirements

Administrators should be able to:

- Add, edit, and archive shipping methods.
- Configure delivery charges.
- Configure estimated delivery times.
- Add, edit, and archive courier companies.
- View all shipments.
- Create shipments for confirmed orders.
- Assign courier companies.
- Enter tracking numbers.
- Add products and quantities to shipments.
- Update shipment status.
- Record tracking locations and notes.
- Mark shipments as delivered.
- Review delivery failures and returned shipments.
- View complete shipment history.

Administrative actions must be permission-controlled.

## 10. Shipping Charges and Order Integration

The existing `orders` table already stores:

- `shipping_paisa`
- `total_paisa`

The checkout process must calculate shipping charges using the selected shipping method and applicable business rules.

The final delivery charge must be stored in the order's shipping amount.

Important:

- Do not recalculate old order charges using current shipping method prices.
- A shipping method price change must not change an existing order.
- `shipments.shipping_cost_paisa` records the actual shipment cost and is not automatically the same as the amount charged to the customer.
- Multiple shipments must not accidentally charge the customer multiple times.
- Refund and shipping adjustments must be handled through authorized application logic.

## 11. Order and Shipment Status Integration

Order status and shipment status are separate.

### Example

| Order status | Shipment status |
|---|---|
| confirmed | pending |
| processing | preparing |
| packed | packed |
| shipped | dispatched |
| shipped | in_transit |
| out_for_delivery | out_for_delivery |
| delivered | delivered |

When an order has multiple shipments:

- The order must not be marked fully delivered until all required shipments are delivered.
- One shipment failing delivery must not incorrectly mark every other shipment as failed.
- Cancelled and returned shipments must be handled according to the remaining order quantities and business rules.

The application service must manage these transitions transactionally.

## 12. Security and Data Integrity

- Enable SQLite foreign keys.
- Use transactions for shipment creation and dispatch.
- Validate shipment ownership server-side.
- Prevent shipping quantities from exceeding ordered quantities.
- Keep shipment history append-only.
- Preserve old shipping records.
- Archive shipping methods and courier companies instead of deleting referenced records.
- Validate external tracking updates.
- Never expose internal administrative information through public tracking pages.
- Avoid storing unnecessary sensitive customer information.

## 13. Future Enhancements

Possible later features:

- Courier API integration.
- Automatic tracking synchronization.
- SMS delivery notifications.
- WhatsApp delivery notifications.
- Email shipment notifications.
- Shipping label generation.
- Printable packing slips.
- Delivery proof and signature uploads.
- Multiple warehouse dispatch.
- Return shipment management.

These features are not required for the initial database migration.

## 14. Database Tables Summary

| No. | Table | Purpose |
|---|---|---|
| 1 | shipping_methods | Available delivery methods |
| 2 | courier_companies | Courier company information |
| 3 | shipments | Shipment records |
| 4 | shipment_items | Products and quantities in each shipment |
| 5 | shipment_events | Tracking and shipment history |

**Total new tables: 5**

**Existing database tables: 28**

**Expected database total after this migration: 33 tables.**

## 15. Implementation Status

- [ ] Design document completed
- [ ] SQL migration prepared
- [ ] Migration SQL validated
- [ ] Migration applied to SQLite
- [ ] Foreign keys verified
- [ ] Constraints tested
- [ ] Shipment event immutability tested

