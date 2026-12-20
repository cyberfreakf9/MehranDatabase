
# 12. STORE SETTINGS AND CONFIGURATION

## 1. Overview

The Store Settings & Configuration module manages the global configuration of Mehran Autos.

It provides a centralized place for administrators to manage store information, business settings, currency, tax configuration, order numbering, and store availability.

The system must support configurable settings without requiring database schema changes whenever a new setting is introduced.

## 2. Database Tables

This module introduces one database table:

- store_settings

The table uses a key-value configuration structure with JSON validation.

## 3. Store Settings Table

Table: `store_settings`

Purpose:

Stores configurable settings used throughout the Mehran Autos application.

Columns:

- id: INTEGER PRIMARY KEY AUTOINCREMENT
- setting_key: TEXT NOT NULL UNIQUE
- setting_value: TEXT NOT NULL
- value_type: TEXT NOT NULL
- setting_group: TEXT NOT NULL
- description: TEXT
- is_public: INTEGER NOT NULL DEFAULT 0
- updated_by: INTEGER
- created_at: TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
- updated_at: TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP

Supported value types:

- string
- number
- boolean
- json

Database constraints:

- setting_key must not be empty.
- setting_value must contain valid JSON.
- value_type must be one of the supported types.
- setting_group must not be empty.
- is_public must be either 0 or 1.
- updated_by references users(id).
- User deletion must be restricted when referenced by settings.
- setting_key must be unique.

## 4. Store Information Settings

Group: `store`

Recommended setting keys:

- store.name
- store.tagline
- store.description
- store.logo
- store.favicon
- store.email
- store.phone
- store.whatsapp
- store.address
- store.city
- store.country
- store.postal_code
- store.website

These settings provide the store's public business identity and contact information.

The initial store configuration should use Mehran Autos as the store name.

## 5. Currency and Regional Settings

Group: `regional`

Recommended setting keys:

- regional.currency_code
- regional.currency_symbol
- regional.currency_position
- regional.decimal_places
- regional.timezone
- regional.date_format
- regional.time_format
- regional.locale

Initial currency:

- Currency code: PKR
- Currency symbol: Rs.
- Decimal places: 2

Currency settings control display and formatting.

All financial database amounts must continue to use integer paisa.

Changing the display currency must not automatically convert or rewrite existing financial records.

## 6. Tax Configuration

Group: `tax`

Recommended setting keys:

- tax.enabled
- tax.display_prices_including_tax
- tax.default_rate
- tax.tax_number
- tax.tax_label

Business rules:

- Tax configuration must be validated on the server.
- Tax rates must be non-negative.
- Tax calculations must use integer paisa and an explicitly defined rounding rule.
- Historical order tax amounts must remain unchanged when tax settings change.
- Tax configuration must not independently modify existing orders.

## 7. Shipping Configuration

Group: `shipping`

Recommended setting keys:

- shipping.enabled
- shipping.default_method_id
- shipping.free_shipping_enabled
- shipping.free_shipping_minimum_paisa
- shipping.default_handling_time_days

Shipping methods and their actual charges remain managed by the existing `shipping_methods` table.

The default method ID must reference a valid shipping method when configured.

Shipping charges must be calculated and verified on the server.

Historical order shipping charges must remain unchanged.

## 8. Order Numbering Settings

Group: `orders`

Recommended setting keys:

- orders.number_prefix
- orders.number_format
- orders.next_sequence
- orders.sequence_padding

Business rules:

- Order numbers must be unique.
- Order numbering must be generated on the server.
- Sequence allocation must be transaction-safe.
- Concurrent orders must not receive duplicate numbers.
- Existing order numbers must never be rewritten after a setting change.
- The existing orders table remains the authoritative record of placed orders.

The application must validate numbering configuration before using it.

## 9. Store Availability and Maintenance Mode

Group: `system`

Recommended setting keys:

- system.maintenance_mode
- system.maintenance_message
- system.allow_admin_during_maintenance
- system.storefront_enabled

Business rules:

- Only authorized administrators may change maintenance settings.
- Maintenance mode must not disable essential administrative access.
- Existing customer orders and records must remain accessible to authorized staff.
- Maintenance mode must not interfere with database backups or scheduled maintenance tasks.
- Server-side enforcement is mandatory.

## 10. Settings Visibility and Security

The `is_public` field determines whether a setting may be exposed to public application clients.

Rules:

- Public settings may be returned by a controlled server-side settings endpoint.
- Private settings must only be accessible to authorized server-side code.
- Never return all settings directly to the storefront.
- Never store passwords, API secrets, payment credentials, private keys, or authentication tokens in this table.
- External service credentials must use a dedicated secure secrets-management approach.
- All settings changes must be authorized and validated.
- Changes to important settings should create entries in the existing audit_logs table.

## 11. Foreign Keys and Data Integrity

Relationship:

- `store_settings.updated_by` references `users.id`.

Deletion behavior:

- ON DELETE RESTRICT

Additional integrity rules:

- Every setting key must be unique.
- Every setting must contain valid JSON.
- Value type must match the actual JSON value.
- Setting group and key must not be blank.
- Public visibility must be explicitly represented by 0 or 1.

The application must validate cross-setting dependencies, such as default shipping method availability.

## 12. Indexes and Performance

Required indexes:

- Unique index on setting_key.
- Index on setting_group.
- Index on is_public.

The unique constraint on setting_key may already create its own index.

Avoid creating a duplicate unique index.

Settings are expected to be read frequently and changed infrequently.

The application may cache validated settings and must invalidate the cache after updates.

## 13. Application-Level Responsibilities

The application must:

- Load settings safely during application initialization.
- Validate setting keys and value types.
- Validate JSON values before saving.
- Provide controlled admin settings management.
- Restrict updates to authorized administrators.
- Expose only approved public settings.
- Validate shipping method references.
- Validate tax and currency configuration.
- Generate unique order numbers transactionally.
- Enforce maintenance mode server-side.
- Record important setting changes in audit_logs.
- Preserve historical order and payment snapshots.
- Handle missing settings using safe defaults.

## 14. Future Enhancements

Possible future improvements:

- Multiple store locations.
- Multi-currency support.
- Advanced tax rules.
- Business hours and holiday schedules.
- Delivery zones.
- Regional shipping rules.
- Store-specific language configuration.
- Settings import and export.
- Configuration versioning and rollback.

These enhancements must preserve existing order and financial records.

## 15. Database Tables Summary and Implementation Status

New tables:

1. store_settings

Expected database table count after migration:

- Current tables: 48
- New tables: 1
- Expected total: 49

Implementation status:

- Database design: Pending verification
- SQL migration: Pending
- Migration tests: Pending
- Actual database migration: Pending
- Database verification: Pending
