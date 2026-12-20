
# Migration 017 — Customer Address Book

## 1. Purpose

Allow registered customers to save multiple delivery addresses and select one default delivery address.

The existing `order_addresses` table remains unchanged. It stores address snapshots belonging to individual orders.

## 2. Table: user_addresses

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| user_id | INTEGER | Required, FK to users |
| label | TEXT | Required; e.g. Home, Office, Shop |
| full_name | TEXT | Required |
| phone | TEXT | Required |
| address_line_1 | TEXT | Required |
| address_line_2 | TEXT | Optional |
| landmark | TEXT | Optional |
| city | TEXT | Required |
| state | TEXT | Optional |
| postal_code | TEXT | Optional |
| country | TEXT | Required, default Pakistan |
| is_default | INTEGER | Required, default 0; only 0 or 1 |
| created_at | TEXT | Required |
| updated_at | TEXT | Required |
| deleted_at | TEXT | Optional; soft deletion |

## 3. Address Rules

1. A customer can save multiple addresses.
2. Address labels are customer-editable text.
3. Each customer can have only one default active delivery address.
4. A customer can change their default address at any time.
5. A customer can delete an address using soft deletion.
6. Deleted addresses cannot be selected for new orders.
7. If the default address is deleted, the application must allow the customer to select another default address.
8. The application must validate address ownership before editing, deleting or selecting an address.
9. Customers cannot access another customer's addresses.

## 4. Database Constraints and Indexes

- Foreign key: user_id references users(id).
- Deleting a user with saved addresses is restricted at database level.
- Boolean check constraint for is_default.
- Partial unique index: one default address per customer, considering only addresses where deleted_at IS NULL.
- Index on user_id for customer address lookup.

## 5. Order Checkout Integration

1. Customer selects a saved delivery address.
2. Application verifies that the address belongs to the logged-in customer and is not deleted.
3. Application copies its details into the existing order_addresses table.
4. The copied address becomes an order snapshot.
5. Later edits or deletion of the saved address must not change an existing order's address.

## 6. Security

- All address operations require server-side customer ownership checks.
- Never trust a customer-supplied user_id without verifying the authenticated session.
- Admin access must follow the existing permission system.
- Do not expose private customer addresses publicly.

## 7. Migration

Migration version: 017  
Migration name: 017_customer_address_book

No existing tables or order records will be modified.
No sample customer addresses will be seeded.
