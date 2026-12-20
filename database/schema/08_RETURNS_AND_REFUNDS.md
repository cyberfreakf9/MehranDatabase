# 08 — RETURNS AND REFUNDS

## 1. Overview

This module manages customer return requests, return approvals,
returned product inspections, refund processing, and return history.

It integrates with the existing:
- users
- orders
- order_items
- payments
- refunds
- inventory
- stock_movements

The system supports partial returns, meaning a customer can
request a return for selected items or quantities from an order.

All monetary values are stored in integer paisa (PKR).

## 2. Database Tables

This module introduces four new tables:

1. return_requests
2. return_items
3. return_events
4. return_refunds

Existing refunds and stock_movements tables will be reused.

## 3. Return Requests Table

Table: return_requests

Purpose:
Stores the main return request submitted by a customer.

Important fields:

- id: Primary key.
- return_reference: Unique human-readable return reference.
- order_id: Related order.
- user_id: Customer who submitted the request.
- return_status: Current return request status.
- return_reason: Customer's overall reason for the return.
- customer_notes: Additional information from customer.
- admin_notes: Internal administrative notes.
- requested_resolution: refund or replacement.
- approved_by: Admin/staff user who approved or rejected the request.
- approved_at: Approval or rejection timestamp.
- received_at: Date returned products were received.
- inspected_at: Inspection completion timestamp.
- completed_at: Return process completion timestamp.
- created_at and updated_at: Record timestamps.
- archived_at: Optional archival timestamp.

Return statuses:

- requested
- under_review
- approved
- rejected
- awaiting_return
- return_in_transit
- received
- inspecting
- partially_approved
- approved_for_refund
- approved_for_replacement
- refund_processing
- replacement_processing
- completed
- cancelled

Rules:

- Every request must belong to an existing order and customer.
- The customer must own the order.
- A request can include one or more order items.
- Multiple return requests may be created for one order.
- The application must verify that the order belongs to the customer.
- The application must prevent returning more units than were ordered.
- The application must account for quantities already included in
  other approved or active return requests.
- Delivered orders are eligible for returns according to the
  store's configured return policy.
- Admin/staff approval decisions must be recorded.
- Rejected and completed requests must retain their history.
- Do not physically delete historical return requests.

## 4. Return Items Table

Table: return_items

Purpose:
Stores individual products and quantities included in a return request.

Important fields:

- id: Primary key.
- return_request_id: Related return request.
- order_item_id: Related original order item.
- requested_quantity: Quantity requested for return.
- approved_quantity: Quantity approved for return.
- received_quantity: Quantity physically received.
- accepted_quantity: Quantity accepted after inspection.
- rejected_quantity: Quantity rejected after inspection.
- item_condition: Condition reported or observed.
- inspection_notes: Inspection details.
- item_resolution: refund, replacement, or rejected.
- restock_status: pending, restocked, damaged, or not_restockable.
- created_at and updated_at: Record timestamps.

Item conditions:

- unopened
- unused
- opened
- used
- damaged
- defective
- unknown

Restock statuses:

- pending
- restocked
- damaged
- not_restockable

Rules:

- Each return item must reference an existing return request.
- Each order item must belong to the same order as its return request.
- Requested quantity must be greater than zero.
- Approved quantity cannot exceed requested quantity.
- Received quantity cannot exceed approved quantity.
- Accepted quantity plus rejected quantity must equal received
  quantity once inspection is completed.
- Only accepted quantities may be considered for restocking.
- Damaged or rejected products must not increase available stock.
- Application logic must prevent cumulative returns from exceeding
  the original ordered quantity.
- Product name, SKU, and price history must remain available through
  the original order item snapshot.

## 5. Return Events Table

Table: return_events

Purpose:
Maintains an append-only history of return request activities.

Important fields:

- id: Primary key.
- return_request_id: Related return request.
- event_type: Event category.
- status: Return status after the event.
- description: Event description.
- performed_by: User who performed the action.
- metadata_json: Optional non-sensitive event metadata.
- event_time: Event timestamp.
- created_at: Record creation timestamp.

Event types:

- return_requested
- return_under_review
- return_approved
- return_rejected
- return_cancelled
- return_dispatched
- return_received
- return_inspection_started
- return_inspection_completed
- return_partially_approved
- refund_approved
- refund_processing
- refund_completed
- replacement_approved
- replacement_processing
- return_completed
- return_note_added

Rules:

- Every event must belong to an existing return request.
- Event records must not be updated or deleted.
- Each status change must create a new event.
- Customer and admin activity must be recorded appropriately.
- Metadata must not contain passwords, payment credentials,
  or other sensitive information.

## 6. Return Refunds Table

Table: return_refunds

Purpose:
Connects return requests to the existing refunds table.

This allows one return request to have multiple refund records
when multiple payment transactions need to be refunded.

Important fields:

- id: Primary key.
- return_request_id: Related return request.
- refund_id: Related existing refund record.
- created_at: Link creation timestamp.

Rules:

- A return request can be linked to multiple refunds.
- Each refund can be linked to no more than one return request.
- Refund amounts and statuses remain managed by the existing
  refunds table.
- Refund records must belong to a payment associated with the
  original order.
- The application must verify this payment/order relationship.
- Total successful refunds must not exceed eligible payment amounts.
- Refund processing must update payment and order payment statuses
  using existing payment management logic.

## 7. Return Approval and Inspection Workflow

Recommended workflow:

1. Customer submits a return request.
2. System validates order ownership and return eligibility.
3. Return request enters requested status.
4. Admin reviews the request.
5. Admin approves, partially approves, or rejects requested items.
6. Customer sends approved products back if required.
7. Staff records receipt of returned products.
8. Staff inspects each returned item.
9. Accepted and rejected quantities are recorded.
10. Admin approves refund or replacement.
11. Refund is processed using the existing refunds system,
    or replacement processing is started.
12. Return request is marked completed when all required actions
    are finished.

A request may be partially approved.

The application must prevent invalid status transitions.

## 8. Inventory Integration

Return inspection must happen before stock is restored.

Rules:

- Accepted and resellable items may be restocked.
- Damaged, defective, or rejected items must not increase
  sellable inventory.
- Restocking must update the existing inventory table.
- Every stock change must create a stock_movements record.
- Use an appropriate existing movement type, such as customer_return
  or adjustment_in, according to the final stock movement rules.
- Inventory changes and stock movement records must be committed
  in one database transaction.
- Prevent duplicate restocking of the same accepted quantity.
- Returned products must not automatically become available
  for sale before inspection.

## 9. Customer Dashboard Requirements

Customers should be able to:

- Submit a return request for an eligible order.
- Select individual order items.
- Enter return quantities and reasons.
- Select requested resolution.
- Add notes and supporting information.
- View return request status.
- View approved and rejected quantities.
- View inspection results where appropriate.
- View refund status and refund history.
- View replacement progress.
- View complete return activity timeline.
- Cancel a request when cancellation is permitted.

Customers must only access their own return requests.

## 10. Admin Dashboard Requirements

Admins and authorized staff should be able to:

- View all return requests.
- Search by return reference, order number, or customer.
- Filter requests by status and date.
- Review customer reasons and notes.
- Approve, partially approve, or reject return items.
- Record returned product receipt.
- Record inspection condition and notes.
- Approve accepted quantities.
- Mark items as restockable or damaged.
- Initiate refunds through existing payment/refund services.
- Manage replacement processing.
- View return and refund history.
- Add internal notes.
- Review return events and staff activity.

All actions must be protected by server-side permissions.

## 11. Security and Data Integrity

- Enforce customer ownership on the server.
- Validate every order and order-item relationship.
- Never trust customer-submitted prices or refund amounts.
- Calculate eligible refund amounts using original order data
  and payment records.
- Use database transactions for approval, refund linking,
  and inventory updates where appropriate.
- Prevent duplicate refund processing.
- Keep return event history immutable.
- Do not store card numbers, CVV, or bank credentials.
- Use soft deletion or archival where appropriate.
- Validate all input using Zod in the application layer.

## 12. Business Rules

1. Only eligible orders can be returned.
2. Return quantities cannot exceed the original ordered quantity.
3. Previously approved or active returns must be considered
   when calculating remaining returnable quantities.
4. Only approved quantities can be received.
5. Inspection determines accepted and rejected quantities.
6. Only accepted, resellable quantities can be restocked.
7. Refunds must be linked to valid payments for the original order.
8. Successful refunds cannot exceed eligible paid amounts.
9. Replacement and refund workflows must not conflict.
10. All important return actions must be recorded in return_events.
11. Historical order and payment records must remain intact.
12. All multi-table financial and inventory changes must be
    transaction-safe.

## 13. Future Enhancements

Possible future features:

- Configurable return window in days.
- Product-specific return eligibility.
- Return shipping labels.
- Courier pickup integration.
- Return image uploads.
- Automated refund gateway integration.
- Replacement order generation.
- Return analytics and reports.
- Return policy management through admin settings.

## 14. Database Tables Summary

New tables:

1. return_requests
2. return_items
3. return_events
4. return_refunds

Existing tables reused:

- users
- orders
- order_items
- payments
- refunds
- inventory
- stock_movements

Expected application table count after migration 008:
38 tables, plus schema_migrations = 39 total.

## 15. Implementation Status

Design document: Created.

SQL migration: Pending.

Migration testing: Pending.

Actual database migration: Pending.

Application services and dashboards: Pending.
