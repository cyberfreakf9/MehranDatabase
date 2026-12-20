# 09 — Customer Support and Contact Management

## 1. Overview

This module manages customer support requests, customer conversations, internal staff communication, and general contact enquiries.

It provides customers with a way to contact Mehran Autos and allows administrators and staff to manage support requests through the admin dashboard.

The system supports:

- Customer support tickets.
- Customer and staff messages.
- Internal staff notes.
- Ticket assignment.
- Ticket priority and status.
- Order-related support.
- Product-related support.
- General contact enquiries.
- Contact enquiry assignment.
- Immutable activity history.
- Customer and admin dashboard integration.

## 2. Database Tables

This module introduces four tables:

| Table | Purpose |
|---|---|
| support_tickets | Stores customer support tickets |
| support_messages | Stores ticket conversations and internal notes |
| support_ticket_events | Stores ticket activity history |
| contact_enquiries | Stores general website contact enquiries |

Existing tables reused:

- users
- orders
- products

## 3. Support Tickets Table

Table: `support_tickets`

Stores customer support requests.

Important fields:

- id
- ticket_number
- customer_id
- order_id (optional)
- product_id (optional)
- subject
- category
- description
- priority
- status
- assigned_to (optional)
- resolved_at
- closed_at
- created_at
- updated_at
- archived_at

Ticket categories:

- order
- payment
- shipping
- return
- refund
- product
- account
- technical
- general
- other

Ticket priorities:

- low
- normal
- high
- urgent

Ticket statuses:

- open
- in_progress
- pending_customer
- pending_staff
- resolved
- closed

Relationships:

- Each ticket belongs to one customer.
- A ticket may reference an order.
- A ticket may reference a product.
- A ticket may be assigned to an administrator or staff member.
- A customer can have multiple tickets.

Data integrity:

- Ticket numbers must be unique.
- Order ownership must match the ticket customer.
- Customers can only access their own tickets.
- Archived tickets remain in the database.
- Ticket status changes must be recorded in the event history.

## 4. Support Messages Table

Table: `support_messages`

Stores conversations and internal notes associated with support tickets.

Important fields:

- id
- ticket_id
- sender_id (optional for system-generated messages)
- sender_role
- message_type
- visibility
- message
- attachment_path (optional)
- created_at
- edited_at

Sender roles:

- customer
- admin
- staff
- system

Message types:

- message
- internal_note

Visibility:

- public
- internal

Rules:

- Every message belongs to a support ticket.
- Customers can only view public messages.
- Internal notes are visible only to authorized administrators and staff.
- Customers cannot create internal notes.
- Message ownership and permissions must be checked server-side.
- Attachments must be validated and stored locally.
- Never expose internal notes through customer APIs.

## 5. Support Ticket Events Table

Table: `support_ticket_events`

Stores an immutable history of ticket activity.

Important fields:

- id
- ticket_id
- event_type
- old_status
- new_status
- description
- performed_by (optional)
- metadata_json (optional)
- event_time
- created_at

Event types:

- ticket_created
- ticket_assigned
- ticket_unassigned
- status_changed
- priority_changed
- customer_message_added
- staff_message_added
- internal_note_added
- ticket_resolved
- ticket_reopened
- ticket_closed
- ticket_archived

Rules:

- Events cannot be updated.
- Events cannot be deleted.
- Every event belongs to a valid support ticket.
- System-generated events may have no user actor.
- Event metadata must contain valid JSON.

## 6. Contact Enquiries Table

Table: `contact_enquiries`

Stores messages submitted through the public Contact Us page.

Important fields:

- id
- enquiry_reference
- user_id (optional)
- name
- email
- phone (optional)
- subject
- message
- status
- priority
- assigned_to (optional)
- admin_notes
- responded_at
- resolved_at
- created_at
- updated_at
- archived_at

Enquiry statuses:

- new
- in_progress
- awaiting_customer
- resolved
- closed
- spam

Enquiry priorities:

- low
- normal
- high
- urgent

Rules:

- Guests can submit enquiries without an account.
- Logged-in customers may have their user ID associated with an enquiry.
- Enquiry references must be unique.
- Only authorized staff can view or manage enquiries.
- Admin notes must never be exposed publicly.
- Enquiries should be archived instead of permanently deleted.
- Server-side validation and spam protection are required.

## 7. Customer Dashboard Requirements

Customers should be able to:

- Create a support ticket.
- View their support tickets.
- View ticket details.
- Send messages and replies.
- Upload permitted attachments.
- View public conversation history.
- View ticket status and priority.
- View the assigned support team member where appropriate.
- Reopen eligible resolved tickets.
- Contact support about an existing order.
- Contact support about a product.

Customers must never access another customer's tickets or private staff notes.

## 8. Admin Dashboard Requirements

Administrators should be able to:

- View all support tickets.
- Search by ticket number.
- Search by customer name, email, or phone.
- Filter by status, category, and priority.
- Assign tickets to staff members.
- Change ticket status and priority.
- Reply to customers.
- Add internal notes.
- View complete ticket history.
- Resolve and close tickets.
- Reopen eligible tickets.
- View and manage contact enquiries.
- Assign enquiries to staff.
- Mark enquiries as spam.
- Add private administrative notes.
- Search and filter enquiries.

## 9. Staff Dashboard Requirements

Authorized staff should be able to:

- View tickets assigned to them.
- View permitted customer information.
- Reply to customers.
- Add internal notes when authorized.
- Update ticket status when permitted.
- View their assigned contact enquiries.
- Record customer support activity.

Staff permissions must be enforced server-side.

## 10. Security and Data Integrity

- All customer access must be verified server-side.
- Staff and administrator permissions must be checked on every protected operation.
- Customer messages must be separated from internal notes.
- Contact forms must use server-side validation.
- Apply rate limits and spam protection to public forms.
- Validate attachment types and file sizes.
- Store uploads locally using safe generated filenames.
- Never trust customer IDs supplied by the browser.
- Preserve historical records using archive fields.
- Support ticket event history must be immutable.
- Avoid storing unnecessary sensitive customer information.

## 11. Business Rules

1. Every support ticket belongs to a registered customer.
2. A ticket may optionally be linked to an order or product.
3. If a ticket references an order, that order must belong to the same customer.
4. Customers can only access their own tickets.
5. Customers can send public messages but cannot create internal notes.
6. Only authorized staff can assign or manage tickets.
7. Every important ticket status change should create an event.
8. Every important assignment change should create an event.
9. Internal notes must remain private.
10. Contact enquiries can be submitted by guests.
11. Enquiry and ticket references must be unique.
12. Historical support records must not be permanently deleted during normal operations.

## 12. Application-Level Responsibilities

The application service layer must handle:

- Ticket reference generation.
- Enquiry reference generation.
- Customer ownership verification.
- Staff permission verification.
- Ticket assignment.
- Ticket status transitions.
- Priority updates.
- Message creation.
- Internal note authorization.
- Event creation.
- Attachment validation and storage.
- Contact form rate limiting.
- Spam detection.
- Transaction-safe ticket updates and event creation.

Related ticket updates and event creation should happen in a single database transaction.

## 13. Future Enhancements

Possible future additions:

- Live chat.
- WhatsApp support integration.
- Email notifications.
- Automatic ticket assignment.
- Customer satisfaction ratings.
- Support response-time reporting.
- Frequently asked questions.
- Knowledge base.
- Automated support replies.

These features are not required for the initial database migration.

## 14. Database Tables Summary

| Table | Description |
|---|---|
| support_tickets | Customer support requests |
| support_messages | Ticket conversations and internal notes |
| support_ticket_events | Immutable ticket activity history |
| contact_enquiries | General contact form submissions |

## 15. Implementation Status

- [ ] Database design completed.
- [ ] Existing database relationships reviewed.
- [ ] Migration SQL created.
- [ ] Migration tested in temporary database.
- [ ] Migration applied to actual database.
- [ ] Database integrity verified.
