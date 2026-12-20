
# Payments Management — Database Design

## 1. Overview

The Payments Management module handles all financial transactions related to customer orders at Mehran Autos.

It connects orders, customers, payment methods, payment attempts, refunds and administrators.

### Main Features

- Support Cash on Delivery (COD).
- Support Bank Transfer.
- Prepare for online payment gateway integration.
- Record multiple payment attempts for one order.
- Track successful and failed payments.
- Verify payments securely on the server.
- Record partial and full refunds.
- Maintain complete payment transaction history.
- Display payment information in the customer dashboard.
- Allow authorized administrators to manage payments.

### Important Rules

- All monetary amounts must use integer paisa.
- Payment records must be linked to orders.
- Never trust browser redirects as proof of payment.
- Never store card numbers or CVV.
- Payment verification must happen on the server.
- Every payment attempt must have a traceable reference.
- Refunds must be recorded separately.
- Payment records must not be permanently deleted.

---

## 2. Payments Table

The `payments` table stores individual payment attempts for customer orders.

One order can have multiple payment records because a customer may retry a failed payment or use a different payment method.

### Table: payments

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| order_id | INTEGER | Related customer order |
| payment_reference | TEXT | Unique internal payment reference |
| gateway_reference | TEXT | External gateway transaction reference |
| payment_method | TEXT | COD, bank transfer or online |
| payment_status | TEXT | Current payment attempt status |
| amount_paisa | INTEGER | Payment amount |
| currency | TEXT | Currency code, default PKR |
| gateway_name | TEXT | Payment gateway name |
| failure_reason | TEXT | Reason for payment failure |
| paid_at | TEXT | Successful payment timestamp |
| verified_at | TEXT | Server verification timestamp |
| created_at | TEXT | Record creation timestamp |
| updated_at | TEXT | Last update timestamp |

### Payment Methods

- cod
- bank_transfer
- online

### Payment Attempt Status Values

- pending
- processing
- succeeded
- failed
- cancelled

### Important Rules

- Every payment must belong to an existing order.
- `payment_reference` must be unique.
- `amount_paisa` must be greater than zero.
- Currency must be PKR initially.
- Failed attempts must remain in the database.
- Multiple payment attempts may belong to one order.
- Gateway references should be unique when provided by the gateway.
- Payment success must be verified on the server.
- A successful payment must have a verified timestamp.
- Payment history must be preserved.

---

## 3. Payment Methods and Order Integration

The payment system must work with the existing `orders` table.

### Cash on Delivery (COD)

- Customer selects COD during checkout.
- Payment record is created with pending status.
- Order may be processed before payment is collected.
- Payment becomes successful when authorized staff confirms collection.
- Collection confirmation must be recorded and traceable.

### Bank Transfer

- Customer selects bank transfer.
- Customer receives the store's bank transfer instructions.
- Customer may submit a transaction reference and payment proof.
- Payment remains pending until an authorized administrator verifies it.
- An administrator confirms or rejects the submitted payment.
- Uploaded payment proof must be stored securely.
- The server must not treat uploaded proof as automatic payment confirmation.

### Online Payment

- Customer selects an available online payment gateway.
- Server creates a payment attempt.
- Customer completes payment through the gateway.
- Gateway sends a server-to-server notification or callback.
- Server verifies the payment using the gateway's trusted verification mechanism.
- Payment status is updated only after successful verification.

### Important Rules

- Order status and payment status must remain separate.
- A failed payment must not automatically cancel an order unless business rules require it.
- Duplicate gateway notifications must not create duplicate successful payments.
- Payment methods must be validated on the server.
- Customers cannot manually mark payments as successful.

---

## 4. Refunds Table

The `refunds` table stores all refund transactions related to customer payments.

An order may have partial or full refunds.

### Table: refunds

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| payment_id | INTEGER | Original payment record |
| refund_reference | TEXT | Unique internal refund reference |
| gateway_refund_reference | TEXT | External gateway refund reference |
| amount_paisa | INTEGER | Refund amount |
| refund_status | TEXT | Current refund status |
| refund_reason | TEXT | Reason for refund |
| processed_by | INTEGER | Administrator who processed refund |
| processed_at | TEXT | Refund processing timestamp |
| created_at | TEXT | Record creation timestamp |
| updated_at | TEXT | Last update timestamp |

### Refund Status Values

- pending
- processing
- succeeded
- failed
- cancelled

### Important Rules

- Every refund must reference an existing payment.
- Refund references must be unique.
- Refund amount must be greater than zero.
- Total successful refunds must not exceed the original successful payment amount.
- Partial refunds must be supported.
- Full refunds must be supported.
- Refund processing must be authorized.
- Refund status must be updated only after appropriate verification.
- Failed refunds must remain in the database.
- Refund history must never be permanently deleted.

### Refund Example

Original successful payment: PKR 5,000

First refund: PKR 1,000

Second refund: PKR 500

Remaining refundable amount: PKR 3,500

All refund calculations must use integer paisa.

---

## 5. Payment History and Audit Trail

The Payments module must maintain a traceable record of payment events.

Payment attempts and refunds are stored in their respective tables.

Administrative verification actions and important payment changes must also be recorded.

### Payment Event Examples

- Payment initiated.
- Payment processing started.
- Payment successful.
- Payment failed.
- Bank transfer submitted.
- Bank transfer verified.
- Bank transfer rejected.
- Refund requested.
- Refund processing started.
- Refund completed.
- Refund failed.

### Important Rules

- Payment events must be associated with the relevant payment or refund.
- Events must include timestamps.
- Administrative actions must identify the responsible user.
- Payment verification results must be traceable.
- Existing audit records must not be overwritten during normal operations.
- Sensitive payment credentials must never be included in logs.

---

## 6. Payment Status and Order Integration

The payment system must keep the order's payment status synchronized with its payment records.

### Order Payment Status Values

- pending
- paid
- failed
- partially_refunded
- refunded

### Status Update Rules

**Pending**

- No successful payment has been confirmed.

**Paid**

- The full amount due has been successfully received.
- For multiple successful payments, the total received must cover the amount due.

**Failed**

- Payment attempts failed and no successful payment has been received.
- A failed attempt must not overwrite an existing successful payment.

**Partially Refunded**

- At least one refund has succeeded, but the full received amount has not been refunded.

**Refunded**

- The full received amount has been successfully refunded.

### Important Rules

- Calculate payment totals on the server.
- Calculate successful refunds separately from pending or failed refunds.
- Prevent overpayment and over-refunding according to business rules.
- Update order payment status transactionally.
- Preserve all previous payment attempts.
- Never allow an unverified gateway callback to change an order's payment status.

---

## 7. Customer Dashboard Requirements

Customers must be able to view their payment information through their dashboard.

### Payment Overview

Display:

- Total orders.
- Paid orders.
- Pending payments.
- Failed payment attempts.
- Partially refunded orders.
- Fully refunded orders.

### Payment History

Customers should be able to view:

- Order number.
- Payment reference.
- Payment method.
- Payment amount.
- Payment status.
- Payment date.
- Refund information.
- Transaction reference where applicable.

### Payment Details

Each payment record should display:

- Payment amount.
- Payment method.
- Payment status.
- Payment reference.
- Gateway name when applicable.
- Payment date and verification date.
- Failure reason when applicable.

### Refund Information

Customers should be able to view:

- Refund reference.
- Original payment reference.
- Refund amount.
- Refund reason.
- Refund status.
- Refund processing date.

### Security Rules

- Customers can access only their own payment records.
- Customers cannot change payment statuses.
- Customers cannot approve refunds.
- Payment ownership must be verified on the server.
- Sensitive gateway information must not be exposed.

---

## 8. Admin Payment Management

Administrators need a dedicated payment management section.

### Payment Dashboard

Display:

- Total successful payments.
- Pending payments.
- Failed payment attempts.
- Total refunded amount.
- Payments received through COD.
- Payments received through bank transfers.
- Payments received through online gateways.

### Payment Management Features

- Search payments by order number.
- Search by payment reference.
- Filter by payment method.
- Filter by payment status.
- Filter by date range.
- View complete payment details.
- View related customer and order information.
- Verify bank transfer submissions.
- Record COD collection.
- Review payment failures.
- Process authorized refunds.
- View payment and refund history.

### Admin Security

- Only authorized administrators and staff can manage payments.
- Payment verification requires appropriate permission.
- Refund processing requires appropriate permission.
- Administrative actions must be recorded.
- Administrators must not be able to change gateway records without proper verification.

---

## 9. Payment Security Requirements

Payment information requires strong security controls.

### General Security

- Never store card numbers.
- Never store CVV.
- Never store online banking passwords.
- Use HTTPS in production.
- Use prepared SQL statements.
- Validate all payment amounts on the server.
- Validate payment ownership.
- Use database transactions for payment updates.
- Preserve payment and refund history.

### Online Gateway Security

- Verify gateway callbacks on the server.
- Validate callback signatures or authentication credentials.
- Use gateway transaction references.
- Prevent duplicate payment processing.
- Use idempotency controls for repeated callbacks.
- Do not trust browser redirects.
- Do not expose secret API keys in frontend code.
- Store gateway credentials securely outside source control.

### Bank Transfer Security

- Validate submitted transaction references.
- Store payment proof in a protected location.
- Do not expose private upload paths publicly.
- Require authorized administrator verification.
- Record who approved or rejected each submission.

### Refund Security

- Verify the original successful payment.
- Prevent refunds exceeding the refundable balance.
- Require authorization.
- Record refund references.
- Verify gateway refund results.
- Preserve failed refund attempts.

### Audit Requirements

Important payment actions must be traceable, including:

- Payment verification.
- Payment rejection.
- COD collection confirmation.
- Refund approval.
- Refund processing.
- Refund failure.

---

## 10. Payment Reconciliation

The system should support reconciliation between internal payment records and external payment providers or bank records.

### Reconciliation Features

- Compare internal payment records with gateway transactions.
- Compare bank transfer records with verified bank statements.
- Identify missing transactions.
- Identify duplicate transaction references.
- Identify amount mismatches.
- Identify payments that require manual review.
- Record reconciliation results.

### Important Rules

- Reconciliation must not automatically mark unverified payments as successful.
- Differences must be reviewed by authorized staff.
- Reconciliation history must be preserved.
- Any correction must be traceable.
- Reconciliation must not overwrite original transaction information.

---

## 11. Database and Business Rules

### Payment Processing Rules

- A payment must belong to an existing order.
- Multiple payment attempts are allowed for one order.
- Failed attempts must remain available for reporting.
- Successful payments must be verified.
- Duplicate gateway notifications must be handled safely.
- Payment processing must be transaction-safe.
- Payment amounts must be validated against the order amount due.

### Refund Processing Rules

- A refund must reference an existing payment.
- Only successful payments can be refunded.
- Total successful refunds must not exceed the original successful payment amount.
- Pending refunds must not count as completed refunds.
- Failed refunds must remain in the database.
- Refund processing must be authorized.

### Historical Data Rules

- Payment records must not be permanently deleted.
- Refund records must not be permanently deleted.
- Payment references must remain unique.
- Gateway references must be protected against duplicate processing.
- Historical transaction details must remain available for reporting.

### Future Expansion

The payment system should be ready for:

- Multiple online payment gateways.
- Additional bank transfer options.
- Payment reconciliation automation.
- Payment receipts.
- Automated refund notifications.
- Additional currencies if the business expands internationally.

---

## 12. Database Tables Summary

The Payments Management module will introduce three new database tables.
| payment_events | Payment and refund event history |
| Table | Purpose |
|---|---|
| payments | Payment attempts and transaction records |
| refunds | Partial and full refund records |

### Existing Tables Used

| Existing Table | Purpose |
|---|---|
| users | Customers and administrators |
| orders | Related customer orders |
| order_items | Purchased products |
| order_status_history | Order tracking history |

### Final Design Summary

- Multiple payment attempts per order are supported.
- COD, bank transfer and online payments are supported.
- Payment verification is performed on the server.
- Failed payment attempts are preserved.
- Partial and full refunds are supported.
- Refunds are linked to original payments.
- Customer and admin payment dashboards are supported.
- Payment security and audit requirements are defined.
- All monetary values use integer paisa.

**Total new database tables: 3**

---

## 13. Payment Events Table

The `payment_events` table will maintain an immutable history of important payment and refund activities.

### Table: payment_events

| Column | Type | Description |
|---|---|---|
| id | INTEGER PRIMARY KEY | Unique event ID |
| payment_id | INTEGER NOT NULL | Related payment |
| refund_id | INTEGER NULL | Related refund, when applicable |
| event_type | TEXT NOT NULL | Type of payment or refund event |
| description | TEXT NULL | Human-readable event description |
| performed_by | INTEGER NULL | User who performed the action |
| metadata_json | TEXT NULL | Additional non-sensitive event information |
| created_at | TEXT NOT NULL | Event timestamp |

### Supported Event Types

- payment_initiated
- payment_processing
- payment_succeeded
- payment_failed
- payment_cancelled
- bank_transfer_submitted
- bank_transfer_verified
- bank_transfer_rejected
- cod_collected
- refund_initiated
- refund_processing
- refund_succeeded
- refund_failed
- refund_cancelled

### Relationships

- One payment can have multiple payment events.
- One refund can have multiple related payment events.
- Each event belongs to a payment.
- `performed_by` references the users table and may be NULL for automated gateway events.

### Security and Data Rules

- Payment events must not be edited or deleted during normal application operation.
- Do not store card numbers, CVV, passwords, banking credentials, or secret gateway keys.
- Metadata must contain only safe, non-sensitive information.
- All important payment and refund operations must create an event.
- Event creation must happen within the relevant database transaction whenever possible.
- Only authorized administrators and staff can view sensitive internal event details.

### Database Tables Summary Update

The Payments Management module introduces three new tables:

| Table | Purpose |
|---|---|
| payments | Payment attempts and transaction records |
| refunds | Partial and full refund records |
| payment_events | Payment and refund event history |

**Total new database tables: 3**
