
# Orders Management — Database Design

## 1. Overview

The Orders Management module handles the complete customer purchasing process for Mehran Autos.

It connects customers, products, inventory, shopping carts, payments, shipping and order tracking.

### Main Features

- Create customer orders during checkout.
- Store purchased product and variant details.
- Preserve product name, SKU and price at purchase time.
- Store billing and shipping address snapshots.
- Calculate order subtotal, discounts, shipping charges and grand total.
- Track order status separately from payment status.
- Maintain complete order status history.
- Integrate with inventory for stock reservation and deduction.
- Support order cancellation and future returns.
- Display order history in the customer dashboard.
- Allow authorized administrators to manage orders.

### Important Rules

- All monetary amounts must be stored as integer paisa.
- Prices must always be calculated on the server.
- Never trust prices submitted by the browser.
- Order records must preserve historical purchase information.
- Customer orders must be accessible only to their owners.
- Checkout must use database transactions.
- Payment confirmation must be verified securely on the server.

---

## 2. Orders Table

The `orders` table stores the main information for every customer order.

### Table: orders

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| order_number | TEXT | Unique human-readable order number |
| user_id | INTEGER | Customer who placed the order |
| order_status | TEXT | Current order status |
| payment_status | TEXT | Current payment status |
| payment_method | TEXT | Selected payment method |
| currency | TEXT | Currency code, default PKR |
| subtotal_paisa | INTEGER | Total item value before discounts |
| discount_paisa | INTEGER | Total discount |
| shipping_paisa | INTEGER | Shipping charges |
| tax_paisa | INTEGER | Applicable tax |
| total_paisa | INTEGER | Final order amount |
| customer_note | TEXT | Optional customer instructions |
| admin_note | TEXT | Internal administrator note |
| placed_at | TEXT | Order placement date |
| confirmed_at | TEXT | Order confirmation date |
| completed_at | TEXT | Order completion date |
| cancelled_at | TEXT | Order cancellation date |
| created_at | TEXT | Record creation timestamp |
| updated_at | TEXT | Last update timestamp |

### Order Status Values

- pending
- confirmed
- processing
- packed
- shipped
- out_for_delivery
- delivered
- cancelled
- on_hold

### Payment Status Values

- pending
- paid
- failed
- partially_refunded
- refunded

### Relationships

- One customer can have many orders.
- Each order belongs to one customer.
- One order can contain multiple order items.
- One order can have multiple status history records.
- One order can have billing and shipping address snapshots.

### Important Rules

- `order_number` must be unique.
- `user_id` references `users.id`.
- Monetary amounts must be zero or positive.
- `total_paisa` must equal subtotal minus discount plus shipping and tax.
- Order status and payment status must remain separate.
- Historical orders must not be deleted when a product is archived.
- Customer ownership must be checked on the server.

---

## 3. Order Items Table

The `order_items` table stores the products purchased in each order.

Every order item preserves a snapshot of the product information at the time of purchase.

### Table: order_items

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| order_id | INTEGER | Parent order |
| product_id | INTEGER | Original product reference |
| variant_id | INTEGER | Optional product variant |
| product_name | TEXT | Product name snapshot |
| product_sku | TEXT | SKU snapshot |
| variant_name | TEXT | Variant name snapshot |
| quantity | INTEGER | Purchased quantity |
| unit_price_paisa | INTEGER | Price per item at purchase |
| discount_paisa | INTEGER | Item-level discount |
| line_total_paisa | INTEGER | Final line total |
| created_at | TEXT | Record creation timestamp |

### Important Rules

- Every item must belong to an existing order.
- Every item must reference an existing product.
- A variant, when supplied, must belong to the referenced product.
- Quantity must be greater than zero.
- Unit price, discount and line total must be nonnegative.
- Product name and SKU must be preserved as historical snapshots.
- Later product price changes must not modify existing order items.
- Product references must be retained for historical reporting.
- Order items must not be permanently deleted after an order is placed.

### Price Calculation

For each order item:

Line subtotal = Quantity × Unit price

Line total = Line subtotal − Item discount

All calculations must use integer paisa and be performed on the server.

---

## 4. Order Addresses

The `order_addresses` table stores billing and shipping address snapshots for each order.

These are snapshots because customers may change their saved addresses after placing an order.

### Table: order_addresses

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| order_id | INTEGER | Related order |
| address_type | TEXT | billing or shipping |
| full_name | TEXT | Recipient name |
| phone | TEXT | Contact phone number |
| email | TEXT | Contact email |
| address_line_1 | TEXT | Main street address |
| address_line_2 | TEXT | Additional address details |
| city | TEXT | City |
| state | TEXT | Province or state |
| postal_code | TEXT | Postal or ZIP code |
| country | TEXT | Country |
| created_at | TEXT | Record creation timestamp |

### Important Rules

- Every address must belong to an existing order.
- Each order must have one billing address and one shipping address.
- An order cannot have duplicate address types.
- `address_type` must be either billing or shipping.
- Address information must be copied from the customer's selected address during checkout.
- Later customer address changes must not modify existing order addresses.
- Address snapshots must be preserved for historical orders.

---

## 5. Order Status Management

Order status represents the fulfillment progress of an order.

It must remain separate from payment status.

### Order Status Workflow

1. pending — Order successfully placed.
2. confirmed — Order verified and accepted.
3. processing — Items are being prepared.
4. packed — Items are packed and ready for dispatch.
5. shipped — Order handed to courier.
6. out_for_delivery — Courier is delivering the order.
7. delivered — Customer has received the order.
8. cancelled — Order cancelled.
9. on_hold — Order temporarily paused.

### Status Transition Rules

- A newly placed order starts as pending.
- Only authorized staff or administrators can confirm orders.
- Processing normally follows confirmed.
- Packed follows processing.
- Shipped follows packed.
- Out for delivery follows shipped.
- Delivered follows out_for_delivery.
- Cancellation is allowed only when business rules permit it.
- On-hold orders require authorized staff action before resuming.
- Invalid status transitions must be rejected by the server.

### Customer Dashboard

Customers should be able to view:

- Current order status.
- Order placement date.
- Confirmation status.
- Processing progress.
- Packing and shipping progress.
- Courier information when available.
- Delivery completion status.
- Cancellation information when applicable.

---

## 6. Payment Status Management

Payment status records the financial state of an order.

### Payment Status Values

| Status | Description |
|---|---|
| pending | Payment not yet confirmed |
| paid | Full payment successfully received |
| failed | Payment attempt failed |
| partially_refunded | Part of the payment refunded |
| refunded | Full payment refunded |

### Payment Methods

The initial system may support:

- Cash on Delivery (COD)
- Bank Transfer
- Online Payment (future gateway integration)

### Important Rules

- Payment status must remain independent of order status.
- COD orders can be pending payment while processing.
- Online payments must be verified on the server.
- Never trust a browser redirect as proof of successful payment.
- Never store card numbers or CVV.
- Payment transactions will be recorded in a separate Payments module.
- Refunds must be recorded and verified.
- Payment status changes must be authorized and traceable.

### Example

An order can have:

- Order status: processing
- Payment status: pending
- Payment method: COD

This is valid because the customer has not paid yet, but the order is being prepared.

---

## 7. Order Status History

The `order_status_history` table records every order status change.

It provides a complete timeline for customers and administrators.

### Table: order_status_history

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| order_id | INTEGER | Related order |
| previous_status | TEXT | Previous order status |
| new_status | TEXT | New order status |
| note | TEXT | Explanation of the status change |
| changed_by | INTEGER | User who changed the status |
| is_customer_visible | INTEGER | Whether customers can see this update |
| created_at | TEXT | Status change timestamp |

### Important Rules

- Every history record must belong to an existing order.
- `previous_status` may be NULL for the initial order status.
- `new_status` must contain a valid order status.
- `changed_by` references `users.id` and may be NULL for system-generated events.
- `is_customer_visible` must be either 0 or 1.
- Every status change must create a history record.
- Existing history records must not be overwritten during normal operations.
- Customers can view only history belonging to their own orders.

### Customer Tracking Timeline

Example:

1. Order placed — Pending.
2. Order confirmed.
3. Processing started.
4. Order packed.
5. Order shipped.
6. Out for delivery.
7. Order delivered.

The timeline will be displayed in the customer dashboard.

---

## 8. Inventory Integration

The Orders module must integrate with the Inventory Management module.

Existing inventory tables:

- `inventory`
- `stock_movements`

### Stock Reservation Workflow

When a customer places an order:

1. Validate product and variant availability.
2. Verify the current selling price.
3. Check available stock.
4. Create the order and order items.
5. Reserve the required stock.
6. Record reservation movements.
7. Commit the transaction.

### Stock Calculation

Available stock:

Available stock = Physical quantity − Reserved quantity

### Order Processing

When an order is confirmed and prepared for dispatch:

- Validate the reserved quantity.
- Deduct physical stock when the order is dispatched.
- Release the corresponding reserved quantity.
- Record the stock deduction in `stock_movements`.

### Order Cancellation

When an eligible order is cancelled:

- Release its reserved stock.
- Do not deduct physical stock if dispatch has not occurred.
- Record the stock release.
- If stock was already dispatched, use the return workflow instead.

### Important Rules

- Stock must never become negative.
- Stock reservation and order creation must use database transactions.
- Do not reserve stock when a product is merely added to a cart.
- Recheck stock during checkout.
- Prevent two simultaneous checkouts from reserving the same available stock.
- Every stock change must be recorded in `stock_movements`.
- Inventory updates must be performed on the server.

---

## 9. Pricing and Order Totals

The Orders module must calculate all order amounts on the server.

### Order-Level Pricing Fields

| Field | Description |
|---|---|
| subtotal_paisa | Total item value before discounts |
| discount_paisa | Total order-level discount |
| shipping_paisa | Shipping charges |
| tax_paisa | Applicable tax |
| total_paisa | Final payable amount |

### Calculation

Subtotal = Sum of order item line subtotals

Order total:

Total = Subtotal − Discounts + Shipping + Tax

### Important Rules

- Store all prices in integer paisa.
- Do not use floating-point values for monetary calculations.
- Recalculate prices during checkout using current database prices.
- Apply product discounts only when authorized and valid.
- Validate discount eligibility and expiry.
- Shipping charges must be calculated by server-side rules.
- Tax must be calculated according to applicable business rules.
- Reject invalid negative amounts.
- Save the final calculated amounts in the order record.
- Later product price changes must not affect existing orders.

### Example

| Description | Amount |
|---|---:|
| Subtotal | PKR 5,000 |
| Discount | PKR 500 |
| Shipping | PKR 200 |
| Tax | PKR 0 |
| Final Total | PKR 4,700 |

This example is illustrative. Actual shipping and tax rules will be configured separately.

---

## 10. Cancellation and Returns

The Orders module must support order cancellation and prepare for a future returns management module.

### Order Cancellation

Customers may request cancellation when business rules permit it.

Administrators and authorized staff can review cancellation requests.

### Cancellation Rules

- Pending orders may be cancelled according to store policy.
- Confirmed or processing orders require cancellation approval.
- Packed or shipped orders may require a return process instead.
- Delivered orders cannot be cancelled.
- Cancellation must update the order status.
- Cancellation must create an order status history record.
- Reserved stock must be released when eligible.
- Payment refunds must be recorded separately.
- Cancellation reasons should be preserved.

### Returns Preparation

The future Returns module should support:

- Customer return requests.
- Return reasons.
- Returned product quantities.
- Return approval or rejection.
- Returned product inspection.
- Refund processing.
- Restocking eligible products.
- Return status history.

Returns must not automatically increase stock until returned products have been inspected and approved for restocking.

---

## 11. Security Requirements

The Orders module contains sensitive customer and transaction information.

### Customer Security

- Customers can access only their own orders.
- Customer ownership must be checked on the server for every order request.
- Customers cannot change order prices or totals.
- Customers cannot modify payment status.
- Customers cannot modify order status directly.
- Customers cannot access another customer's addresses or order items.

### Administrator Security

- Only authorized administrators and staff can manage orders.
- Order status changes require appropriate permissions.
- Payment status changes must be securely verified.
- Cancellation and refund operations must be traceable.
- Administrative actions should be recorded.

### Database Security

- Use prepared SQL statements.
- Use database transactions for checkout.
- Enforce foreign-key relationships.
- Validate all submitted information on the server.
- Preserve historical order information.
- Avoid permanently deleting completed orders.
- Never store payment card numbers or CVV.
- Do not trust prices, discounts, stock or payment confirmations from the browser.

---

## 12. Database Tables Summary

The Orders Management module will introduce three new database tables.

| Table | Purpose |
|---|---|
| orders | Main customer order records |
| order_items | Purchased product and variant snapshots |
| order_addresses | Billing and shipping address snapshots |
| order_status_history | Complete order status timeline |

### Existing Tables Used

| Existing Table | Purpose |
|---|---|
| users | Customer and staff accounts |
| products | Product information |
| product_variants | Product variant information |
| inventory | Current stock and reserved quantities |
| stock_movements | Inventory movement history |
| shopping_carts | Customer and guest carts |
| shopping_cart_items | Cart products |

### Final Design Summary

- Orders preserve historical purchase information.
- Order items preserve product and price snapshots.
- Billing and shipping addresses are stored separately.
- Order status and payment status are independent.
- Order status history provides a complete tracking timeline.
- Inventory reservation and deduction are transaction-safe.
- All financial values use integer paisa.
- Customer order access is protected by server-side ownership checks.

**Total new database tables: 4**
