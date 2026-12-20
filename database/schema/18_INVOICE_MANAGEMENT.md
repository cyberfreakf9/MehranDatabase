# 18 — INVOICE MANAGEMENT

## 1. Purpose

This module manages customer invoices and refund credit notes for Mehran Autos.

An invoice is automatically generated when a customer successfully places an order. It preserves the customer, store, product, pricing, and order information as it existed when the invoice was issued.

Invoices are historical financial documents. Changes to products, customer addresses, store settings, or order information must not change an already-issued invoice.

## 2. Main Requirements

- Automatically generate an invoice when an order is placed.
- Generate invoices for all payment methods, including Cash on Delivery (COD).
- COD invoices must initially show payment status as `unpaid`.
- Online payments must reflect the verified payment state at invoice issuance.
- Each order can have only one original invoice.
- Each invoice must have a unique invoice number.
- Preserve store and customer information as snapshots.
- Preserve product names, SKUs, quantities, prices, and discounts.
- Use PKR and integer paisa for monetary values.
- Support partial and full refund credit notes.
- Generate PDF invoices locally when requested.
- Keep invoice history even if an order is cancelled or refunded.
- Do not store PDF files inside SQLite.

## 3. Database Tables

This migration creates three tables:

1. `invoices`
2. `invoice_items`
3. `invoice_credit_notes`

---

## 4. Table: invoices

Stores the original invoice for an order.

### Fields

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| order_id | INTEGER | Related order; unique |
| invoice_number | TEXT | Unique invoice number |
| invoice_status | TEXT | issued or voided |
| currency | TEXT | Currency snapshot, normally PKR |
| payment_status_at_issue | TEXT | Payment status when invoice was issued |
| customer_name | TEXT | Customer name snapshot |
| customer_phone | TEXT | Customer phone snapshot |
| customer_email | TEXT | Customer email snapshot |
| billing_address_line_1 | TEXT | Billing address snapshot |
| billing_address_line_2 | TEXT | Optional address |
| billing_city | TEXT | Billing city |
| billing_state | TEXT | Optional state or province |
| billing_postal_code | TEXT | Optional postal code |
| billing_country | TEXT | Billing country |
| store_name | TEXT | Store name snapshot |
| store_address | TEXT | Store address snapshot |
| store_phone | TEXT | Store phone snapshot |
| store_email | TEXT | Store email snapshot |
| tax_registration_number | TEXT | Optional tax registration number |
| subtotal_paisa | INTEGER | Original merchandise subtotal |
| discount_paisa | INTEGER | Total discount |
| shipping_paisa | INTEGER | Shipping amount |
| tax_paisa | INTEGER | Tax amount |
| total_paisa | INTEGER | Final invoice total |
| issued_at | TEXT | Invoice issue timestamp |
| created_at | TEXT | Record creation timestamp |

### Rules

- `order_id` must reference an existing order.
- `order_id` must be unique: one original invoice per order.
- `invoice_number` must be unique.
- Invoice totals must be non-negative.
- Currency and all financial amounts must be copied from the order.
- Store information must be copied from the applicable store settings when the invoice is generated.
- Customer information must be copied from the order's saved address and customer details.
- Do not depend on the customer's current profile or address after invoice creation.
- `payment_status_at_issue` is a historical snapshot, not a live payment-status field.
- COD invoices must have `payment_status_at_issue = 'unpaid'`.
- An invoice must not be silently rewritten after issuance.
- Voiding an invoice must be a controlled administrative operation with an audit record and an explanation.
- A cancelled or refunded order must not automatically delete its invoice.

### Invoice Number

Use a unique invoice number with a readable format, for example:

`MA-INV-000001`

The application generates invoice numbers safely inside the order-placement database transaction. The database unique constraint prevents duplicate numbers.

---

## 5. Table: invoice_items

Stores permanent product line snapshots belonging to an invoice.

### Fields

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| invoice_id | INTEGER | Related invoice |
| order_item_id | INTEGER | Original order item reference |
| product_name | TEXT | Product name snapshot |
| product_sku | TEXT | SKU snapshot |
| variant_name | TEXT | Optional variant snapshot |
| quantity | INTEGER | Purchased quantity |
| unit_price_paisa | INTEGER | Unit price snapshot |
| discount_paisa | INTEGER | Line discount snapshot |
| line_total_paisa | INTEGER | Final line total snapshot |
| created_at | TEXT | Record creation timestamp |

### Rules

- Every invoice item must belong to an existing invoice.
- Each original order item must appear only once per invoice.
- Product names and SKUs must be copied from the order item, not fetched from the current product catalogue.
- Quantity must be greater than zero.
- Unit price, discount, and line total must be non-negative.
- All monetary values use integer paisa.
- Editing or archiving a product must never change an existing invoice item.

---

## 6. Table: invoice_credit_notes

Stores credit notes issued against an original invoice when a refund is processed.

### Fields

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| invoice_id | INTEGER | Related original invoice |
| refund_id | INTEGER | Related refund record; unique |
| credit_note_number | TEXT | Unique credit note number |
| credit_note_status | TEXT | issued or voided |
| currency | TEXT | Currency snapshot |
| amount_paisa | INTEGER | Credit note amount |
| reason | TEXT | Refund or adjustment explanation |
| issued_at | TEXT | Issue timestamp |
| created_at | TEXT | Record creation timestamp |

### Rules

- Every credit note must reference an existing invoice.
- Every credit note must reference an existing refund.
- A refund must not generate duplicate credit notes.
- Credit note numbers must be unique.
- Credit note amounts must be greater than zero.
- Credit note currency must match the original invoice currency.
- The application must verify that the refund belongs to the same order as the invoice.
- Partial refunds can generate separate credit notes.
- Multiple credit notes may exist for one invoice.
- A credit note must never exceed the remaining refundable amount for that invoice.
- Credit notes preserve the original invoice and do not rewrite it.
- Credit note creation must happen transactionally with the relevant refund operation.

---

## 7. Automatic Invoice Generation

Invoice creation must happen in the same database transaction as order placement.

### Process

1. Customer completes checkout.
2. Application validates the cart, customer, address, stock, pricing, and payment method.
3. Application creates the order.
4. Application creates the order items.
5. Application saves the order address snapshot.
6. Application calculates and records the final order totals.
7. Application creates the invoice using the order, order items, address, and store settings.
8. Application commits the transaction.

If invoice creation fails, the entire order-placement transaction must roll back.

This prevents an order from being placed without its required invoice.

### Payment status at issuance

| Payment method/state | Invoice payment status |
|---|---|
| Cash on Delivery | unpaid |
| Bank transfer awaiting verification | pending |
| Online payment awaiting verification | pending |
| Verified successful payment | paid |
| Failed payment | unpaid |

The application must use the actual verified payment result. A customer must never be able to mark an online payment as paid.

The invoice's payment status at issuance is a historical snapshot. Later payment collection or refund activity must be recorded in the payment and refund system rather than silently changing the original invoice.

---

## 8. Store Information Snapshot

At invoice creation, the application copies the applicable values from `store_settings`.

The snapshot should include:

- Store name
- Store address
- Store phone
- Store email
- Tax registration number, when applicable

If a store setting changes later, existing invoices must retain the old value.

Optional details that are not configured must be stored as NULL rather than fabricated.

---

## 9. Customer Information Snapshot

The application copies customer information from the order and its saved address records.

The invoice must preserve:

- Customer name
- Customer phone
- Customer email, when available
- Billing address

The invoice must not depend on the customer's current profile or reusable address book.

The existing `order_addresses` table remains unchanged and continues to preserve order address snapshots.

---

## 10. PDF Invoice Generation

PDF files are generated locally on demand.

The database stores invoice information, not the PDF binary.

PDF output should include:

- Mehran Autos branding
- Invoice number
- Issue date
- Store contact and address
- Customer details
- Product descriptions
- SKU and variant information
- Quantity
- Unit price
- Discounts
- Subtotal
- Shipping
- Tax, when applicable
- Final total
- Payment status at issuance
- Currency

Generated PDF files can be saved in the local uploads directory using a controlled filename based on the invoice ID.

The application must verify customer ownership or administrator permission before displaying or downloading an invoice.

---

## 11. Refund and Credit Note Workflow

1. An authorized refund is processed through the existing refund system.
2. The application verifies the related order and original invoice.
3. The application checks the remaining refundable balance.
4. The application creates a credit note linked to the invoice and refund.
5. The credit note is assigned a unique number.
6. The credit note and refund operation are committed together.
7. The original invoice remains unchanged.

A partial refund must not be treated as a full refund.

---

## 12. Security and Data Integrity

- Customers can only view invoices belonging to their own orders.
- Administrators require appropriate permissions to view or manage invoices.
- Invoice numbers must be unique.
- Invoice items must belong to their referenced invoice.
- Credit notes must belong to the same order as their referenced refund.
- Financial values must be integer paisa.
- All invoice creation must be transaction-safe.
- Issued invoice history must be preserved.
- Invoice and credit note changes must be auditable.
- PDF files must not be publicly accessible without authorization.
- Do not store card numbers, CVV, or other prohibited payment credentials.

---

## 13. Existing Tables Reused

This module reuses the existing:

- `orders`
- `order_items`
- `order_addresses`
- `payments`
- `refunds`
- `return_refunds`
- `store_settings`
- `users`

No existing table needs to be replaced.

---

## 14. Migration 018 Deliverables

Migration file:

`database/migrations/018_invoice_management.sql`

Test file:

`database/test-migration-018.js`

Apply file:

`database/apply-migration-018.js`

Verification file:

`database/verify-invoice-management-018.js`

Documentation:

`database/schema/18_INVOICE_MANAGEMENT.md`

Expected new tables:

1. `invoices`
2. `invoice_items`
3. `invoice_credit_notes`

All migration tests must pass before applying the migration to the real database.

**End of Migration 018 Design**
