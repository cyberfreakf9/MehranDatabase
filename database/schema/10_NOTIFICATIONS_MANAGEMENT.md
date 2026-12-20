# 10 — Notifications Management

## 1. Overview

The Notifications Management module handles customer, administrator, and staff notifications throughout the Mehran Autos ecommerce platform.

It provides a centralized notification system for important activities and updates.

The initial implementation stores notifications locally in SQLite and displays them through the website dashboards.

Future integrations may include email, WhatsApp, and SMS.

Main capabilities:

- In-app notifications.
- Order notifications.
- Payment and refund notifications.
- Shipping and delivery notifications.
- Return and replacement notifications.
- Support ticket notifications.
- Admin and staff notifications.
- Read and unread tracking.
- Notification preferences.
- Notification delivery history.
- Notification archival.

## 2. Database Tables

This module introduces four tables:

| Table | Purpose |
|---|---|
| notifications | Stores individual user notifications |
| notification_preferences | Stores user notification settings |
| notification_deliveries | Tracks email, WhatsApp, SMS and in-app delivery attempts |
| notification_events | Stores immutable notification activity history |

Existing tables reused:

- users
- orders
- payments
- refunds
- shipments
- return_requests
- support_tickets

## 3. Notifications Table

Table: `notifications`

Stores notifications for registered customers, administrators, and staff.

Important fields:

- id
- user_id
- notification_type
- title
- message
- action_url (optional)
- related_entity_type (optional)
- related_entity_id (optional)
- priority
- is_read
- read_at
- created_at
- archived_at
- expires_at

Notification types:

- order_created
- order_confirmed
- order_processing
- order_shipped
- order_delivered
- order_cancelled
- payment_received
- payment_failed
- refund_processed
- shipment_update
- return_requested
- return_approved
- return_rejected
- return_completed
- support_ticket_created
- support_reply
- support_ticket_updated
- account_update
- system_announcement
- admin_alert
- staff_assignment

Priority:

- low
- normal
- high
- urgent

Rules:

- Every notification belongs to one registered user.
- A user may have multiple notifications.
- Notifications are private to their recipient.
- Read/unread status is maintained independently for each user.
- Notifications may optionally reference an application record.
- Action URLs must be validated by the application.
- Notifications should be archived rather than permanently deleted during normal operations.
- Expired notifications may be hidden from normal dashboard views.

## 4. Notification Preferences Table

Table: `notification_preferences`

Stores each user's notification preferences.

Important fields:

- id
- user_id
- notification_type
- channel
- is_enabled
- created_at
- updated_at

Channels:

- in_app
- email
- whatsapp
- sms

Rules:

- A user can configure multiple notification types.
- Each user can have separate preferences for different channels.
- Each user and notification type and channel combination must be unique.
- In-app notifications can be controlled independently from external channels.
- Critical account and security notifications may have mandatory delivery rules.
- Preference checks must happen in the application notification service.

## 5. Notification Deliveries Table

Table: `notification_deliveries`

Tracks notification delivery attempts.

Important fields:

- id
- notification_id
- channel
- delivery_status
- recipient
- provider
- provider_reference
- attempt_number
- error_message
- attempted_at
- delivered_at
- created_at
- updated_at

Channels:

- in_app
- email
- whatsapp
- sms

Delivery statuses:

- pending
- processing
- sent
- delivered
- failed
- cancelled

Rules:

- One notification can have multiple delivery records.
- Failed deliveries may be retried.
- Every attempt must have an attempt number.
- Provider references are optional.
- Sensitive provider credentials must never be stored here.
- Recipient information must be handled securely.
- Delivery attempts should be preserved for auditing.
- In-app delivery can be recorded separately from external delivery.

## 6. Notification Events Table

Table: `notification_events`

Stores immutable notification activity history.

Important fields:

- id
- notification_id
- event_type
- old_status
- new_status
- description
- performed_by
- metadata_json
- event_time
- created_at

Event types:

- notification_created
- notification_read
- notification_unread
- notification_archived
- notification_expired
- delivery_started
- delivery_sent
- delivery_failed
- delivery_completed
- notification_cancelled

Rules:

- Events cannot be updated.
- Events cannot be deleted.
- Every event belongs to a valid notification.
- System-generated events may have no user actor.
- Metadata must contain valid JSON.

## 7. Customer Dashboard Requirements

Customers should be able to:

- View notifications.
- View unread notification count.
- Open notification details.
- Mark notifications as read.
- Mark notifications as unread.
- Mark all notifications as read.
- Archive notifications.
- Navigate to related orders, payments, shipments, returns, or support tickets.
- Configure notification preferences.
- View available notification channels.

Customers must only access their own notifications.

## 8. Admin Dashboard Requirements

Administrators should be able to:

- View system notification activity.
- Create system announcements.
- Send notifications to selected users when authorized.
- View notification delivery history.
- Review failed delivery attempts.
- Retry eligible failed deliveries.
- Configure system-wide notification rules.
- Review notification activity.
- Monitor notification delivery performance.

Bulk notifications must use controlled server-side processes.

## 9. Staff Dashboard Requirements

Authorized staff should be able to:

- Receive assigned-task notifications.
- Receive relevant order and support updates.
- View their own notifications.
- Mark notifications as read.
- Open related records when permitted.
- Receive assignment and operational alerts.

Staff must not access notifications belonging to other users.

## 10. Security and Data Integrity

- Notification ownership must be checked server-side.
- Users must not access another user's notifications.
- All notification creation must happen through authorized application services.
- Validate notification types and priorities.
- Validate internal action URLs.
- Do not expose sensitive information in notification messages.
- Do not store email, WhatsApp, or SMS provider credentials in the database.
- Restrict access to delivery error details.
- Preserve notification history for auditing.
- Prevent updates and deletions of notification events.
- Apply rate limits to bulk notification operations.

## 11. Business Rules

1. Every notification belongs to one valid user.
2. Notifications are private to their recipient.
3. Every notification must have a title and message.
4. Notification types and priorities must be validated.
5. Read status must be tracked per notification.
6. Notification preferences must be unique per user, type, and channel.
7. A notification may have multiple delivery attempts.
8. Failed delivery attempts must be recorded.
9. Retrying a failed delivery creates a new delivery attempt.
10. Delivery status must be updated independently of the notification read status.
11. Notification events must be immutable.
12. Archived notifications must remain in the database.

## 12. Application-Level Responsibilities

The application notification service must handle:

- Notification creation.
- Notification type validation.
- Recipient verification.
- Read and unread operations.
- Notification archival.
- Notification expiration.
- Preference management.
- Delivery queue processing.
- Delivery attempt tracking.
- Failed delivery retries.
- Channel selection.
- Internal URL validation.
- Bulk notification authorization.
- Transaction-safe notification creation and event recording.

Notification creation and its initial event should be recorded in a single database transaction.

External delivery should be handled independently so a failed email or WhatsApp request does not roll back a successful order or payment operation.

## 13. Future Enhancements

Possible future additions:

- Email notifications.
- WhatsApp Business API integration.
- SMS gateway integration.
- Browser push notifications.
- Mobile push notifications.
- Notification templates.
- Scheduled notifications.
- Automated delivery retry workers.
- Notification analytics.
- Customer notification digest.
- Marketing campaign notifications.

These features are not required for the initial database migration.

## 14. Database Tables Summary

| Table | Description |
|---|---|
| notifications | User notifications |
| notification_preferences | User notification settings |
| notification_deliveries | Channel delivery attempts |
| notification_events | Immutable notification activity history |

## 15. Implementation Status

- [ ] Database design completed.
- [ ] Existing database relationships reviewed.
- [ ] Migration SQL created.
- [ ] Migration tested in temporary database.
- [ ] Migration applied to actual database.
- [ ] Database integrity verified.