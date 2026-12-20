
# 11. ADMIN ACTIVITY AND AUDIT LOGS

## 1. Overview

The Admin Activity and Audit Logs module records important actions performed by administrators, staff members and automated system processes.

Its purpose is to provide accountability, security monitoring, historical records and operational transparency.

The module must preserve historical records and prevent unauthorized modification or deletion.

Main capabilities:

- Admin and staff activity tracking.
- Product and category change tracking.
- User account and permission change tracking.
- Order, payment, refund and return activity.
- Inventory and stock adjustment tracking.
- Authentication and security activity.
- Before-and-after change history.
- Searchable audit history in the Admin Dashboard.

## 2. Database Tables

This module introduces two tables:

1. `audit_logs`
2. `audit_log_changes`

Existing tables reused:

- users
- roles
- permissions
- role_permissions
- products
- categories
- brands
- inventory
- stock_movements
- orders
- payments
- refunds
- shipments
- return_requests
- support_tickets

The audit module must not duplicate the operational records stored in these existing tables.

## 3. Audit Logs Table

Table: `audit_logs`

Purpose:

Stores one record for each important administrative, staff or system action.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| actor_user_id | INTEGER | User who performed the action; nullable for system actions |
| actor_type | TEXT | admin, staff, system |
| action | TEXT | Action performed |
| module | TEXT | Application module |
| entity_type | TEXT | Type of affected record |
| entity_id | INTEGER | ID of affected record |
| target_user_id | INTEGER | User affected, if applicable |
| description | TEXT | Human-readable action description |
| severity | TEXT | low, normal, high, critical |
| ip_address | TEXT | Request IP address, if available |
| user_agent | TEXT | Browser or client information |
| request_id | TEXT | Request correlation identifier |
| metadata_json | TEXT | Additional structured metadata |
| created_at | TEXT | Event timestamp |

Important rules:

- Every audit record must have an action and module.
- Actor information must be validated by the application.
- System-generated events may have a NULL actor_user_id.
- Entity type and entity ID are polymorphic references.
- The application validates the affected entity.
- IP address and user agent must be handled as potentially sensitive data.
- Metadata must contain valid JSON.
- Never store passwords, password hashes, session tokens, reset tokens, API keys, card numbers or CVV values.

## 4. Audit Action Categories

The application should support these action categories:

### Product and Catalog

- product_created
- product_updated
- product_archived
- product_restored
- product_deleted
- category_created
- category_updated
- category_archived
- brand_created
- brand_updated
- product_image_added
- product_image_removed

### Inventory

- stock_received
- stock_adjusted
- stock_reserved
- stock_released
- stock_returned
- stock_corrected

### Users and Permissions

- user_created
- user_updated
- user_archived
- user_restored
- user_role_changed
- permission_assigned
- permission_removed
- account_suspended
- account_activated

### Orders and Payments

- order_updated
- order_cancelled
- order_status_changed
- payment_verified
- payment_rejected
- refund_created
- refund_approved
- refund_rejected
- return_approved
- return_rejected

### Shipping and Customer Support

- shipment_created
- shipment_updated
- tracking_updated
- support_ticket_assigned
- support_ticket_status_changed
- support_message_added

### Authentication and Security

- login_success
- login_failed
- logout
- password_changed
- password_reset_requested
- account_locked
- account_unlocked
- security_settings_changed

### Administration

- admin_setting_changed
- system_announcement_created
- data_export_requested
- backup_created
- audit_log_viewed

The application must validate action names before inserting records.

## 5. Audit Log Changes Table

Table: `audit_log_changes`

Purpose:

Stores field-level before-and-after values for important record changes.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| audit_log_id | INTEGER | Related audit log |
| field_name | TEXT | Changed field |
| old_value | TEXT | Previous value |
| new_value | TEXT | New value |
| value_type | TEXT | text, number, boolean, json, null |
| created_at | TEXT | Timestamp |

Rules:

- One audit log may have multiple field changes.
- Each change must reference an existing audit log.
- Sensitive fields must never be recorded.
- Before-and-after values should be normalized.
- Large binary data and uploaded files must not be stored here.
- JSON values must be validated by the application.
- Changes must be inserted in the same transaction as their parent audit log.

Example:

A product price changes from PKR 5,000 to PKR 5,500.

Audit log:
- action: product_updated
- module: products
- entity_type: product
- entity_id: 25

Audit change:
- field_name: price
- old_value: 5000
- new_value: 5500
- value_type: number

Prices in the database are stored in integer paisa. The example values must therefore be represented in paisa when recording actual database values.

## 6. Foreign Keys and Data Integrity

Relationships:

- audit_logs.actor_user_id references users.id.
- audit_logs.target_user_id references users.id.
- audit_log_changes.audit_log_id references audit_logs.id.

Foreign-key deletion behavior:

- Actor and target user references use ON DELETE RESTRICT.
- Audit changes use ON DELETE RESTRICT.
- Historical audit records must not disappear when an account is archived.
- User accounts should use the existing soft-delete approach.

Polymorphic entity references are validated by the application because one entity column may refer to different tables.

## 7. Admin Dashboard Requirements

Create an Audit Logs section in the Admin Dashboard.

Features:

- View recent administrative activity.
- Search by action or description.
- Filter by administrator or staff member.
- Filter by module.
- Filter by action category.
- Filter by severity.
- Filter by date range.
- Search by entity type and entity ID.
- Open an audit record to view its details.
- View field-level before-and-after changes.
- Export authorized audit reports.

Default sorting:

Newest records first.

Pagination is required. The application must not load the entire audit history into memory.

## 8. Staff Dashboard Requirements

Staff activity should also be recorded where appropriate.

Examples:

- Updating an order.
- Updating shipment tracking.
- Adjusting inventory.
- Responding to customer support tickets.
- Processing an approved return.

Staff must not be able to modify or delete audit records.

Staff must not automatically receive access to the complete audit history.

## 9. Security and Permissions

Only authorized administrators may access the complete audit history.

Requirements:

- Verify permissions on the server.
- Do not rely on hidden frontend controls for security.
- Restrict audit report exports.
- Prevent unauthorized access to IP addresses and user-agent information.
- Validate all metadata.
- Apply rate limits to audit search and export endpoints.
- Never expose sensitive authentication information.
- Prevent audit records from being edited or deleted.
- Record privileged audit-history access where appropriate.
- Protect audit information from ordinary customer and staff access.

The audit system must not expose private customer information unnecessarily.

## 10. Immutable Audit History

Audit records are historical evidence and must be append-only.

Database triggers will prevent:

- UPDATE on audit_logs.
- DELETE on audit_logs.
- UPDATE on audit_log_changes.
- DELETE on audit_log_changes.

New events and changes may be inserted.

If an incorrect event is recorded, the system must create a corrective audit event instead of editing the original record.

Normal database maintenance and disaster recovery must use controlled backup and restoration procedures.

## 11. Business Rules

1. Important administrative and staff actions must generate audit records.
2. Audit records must identify the actor whenever possible.
3. Automated actions must be identified as system actions.
4. Audit events must include a timestamp.
5. Important field changes should include before-and-after values.
6. Audit records and their change records must be inserted transactionally.
7. Failed operations must not produce misleading successful-change records.
8. Failed login attempts may be recorded separately as security events.
9. Audit records must not contain passwords, tokens or payment card details.
10. Archived users must remain identifiable through historical records.
11. Audit history must be immutable.
12. Access to audit history must be permission-controlled.

## 12. Application-Level Responsibilities

The database provides storage and integrity constraints. The application must implement the complete audit workflow.

Responsibilities:

- Create audit records after authorized actions.
- Validate actor identity and permissions.
- Validate action names and modules.
- Capture permitted before-and-after values.
- Exclude sensitive fields.
- Validate JSON metadata.
- Insert audit logs and changes in transactions.
- Record system-generated activity.
- Implement filtering and pagination.
- Enforce server-side access control.
- Implement secure audit report exports.
- Protect audit information from unauthorized users.
- Avoid logging misleading events when an operation fails.

For critical operations, audit insertion must be part of the same transaction as the business change.

For security events such as failed login attempts, record the event through a separate safe logging path even when authentication fails.

## 13. Future Enhancements

Possible future features:

- Advanced audit analytics.
- Security anomaly detection.
- Suspicious login alerts.
- Administrator activity reports.
- Exportable compliance reports.
- External tamper-evident audit backups.
- Hash-chained audit records.
- Automated retention policies.
- Security monitoring dashboard.
- Alerting for sensitive administrative actions.

External audit storage is a future enhancement and is not required for the initial local SQLite version.

## 14. Database Tables Summary

New tables:

| Table | Purpose |
|---|---|
| audit_logs | Stores administrative, staff and system activity |
| audit_log_changes | Stores field-level before-and-after changes |

Existing tables reused:

- users
- roles
- permissions
- products
- categories
- inventory
- orders
- payments
- refunds
- shipments
- return_requests
- support_tickets

Expected new tables: 2.

Expected total database tables after Migration 011: 48.

## 15. Implementation Status

Design status: Complete after review.

Migration status: Pending.

Testing status: Pending.

Application integration status: Pending.

Admin Dashboard integration status: Pending.
