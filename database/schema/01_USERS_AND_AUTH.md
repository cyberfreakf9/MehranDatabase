# Mehran Autos — Users & Authentication Database Design

## 1. Users Table

**Table:** `users`

Stores login and account information for every registered user.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key, auto-increment |
| full_name | TEXT | Required |
| email | TEXT | Required, unique, normalized to lowercase |
| phone | TEXT | Optional, normalized |
| password_hash | TEXT | Required |
| role_id | INTEGER | Foreign key to roles.id |
| status | TEXT | active, inactive, suspended |
| email_verified_at | TEXT | Nullable |
| phone_verified_at | TEXT | Nullable |
| last_login_at | TEXT | Nullable |
| created_at | TEXT | Required |
| updated_at | TEXT | Required |
| deleted_at | TEXT | Nullable, for soft deletion |

### Rules
- Never store plaintext passwords.
- Email addresses must be unique after normalization.
- Only active users may authenticate.
- Use server-side authorization for protected actions.
- Do not permanently delete users who have historical orders.

## 2. Roles Table

**Table:** `roles`

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| name | TEXT | Required, unique |
| description | TEXT | Optional |
| created_at | TEXT | Required |

Initial roles:
- admin
- customer
- staff

Roles must be managed centrally rather than hardcoded throughout the application.

## 3. Permissions Table

**Table:** `permissions`

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| name | TEXT | Required, unique |
| description | TEXT | Optional |
| created_at | TEXT | Required |

Example permissions:
- products.view
- products.create
- products.update
- products.delete
- orders.view
- orders.manage
- users.view
- users.manage
- inventory.manage
- reports.view
- settings.manage

## 4. Role Permissions Table

**Table:** `role_permissions`

| Column | Type | Rules |
|---|---|---|
| role_id | INTEGER | Foreign key to roles.id |
| permission_id | INTEGER | Foreign key to permissions.id |

Constraints:
- Composite primary key: role_id + permission_id.
- Both foreign keys must be enforced.
- Prevent duplicate role-permission assignments.

## 5. Customer Profiles Table

**Table:** `customer_profiles`

Stores additional information about customers separately from their login credentials.

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| user_id | INTEGER | Required, unique, foreign key to users.id |
| profile_image | TEXT | Nullable |
| date_of_birth | TEXT | Nullable |
| gender | TEXT | Nullable |
| notes | TEXT | Nullable |
| created_at | TEXT | Required |
| updated_at | TEXT | Required |

## 6. User Sessions Table

**Table:** `user_sessions`

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| user_id | INTEGER | Required, foreign key to users.id |
| token_hash | TEXT | Required, unique |
| expires_at | TEXT | Required |
| created_at | TEXT | Required |
| last_used_at | TEXT | Nullable |
| revoked_at | TEXT | Nullable |

Security:
- Store only a cryptographic hash of the session token.
- Never store the original session token.
- Expired and revoked sessions must be rejected.
- Use secure, HttpOnly, SameSite cookies.

## 7. Password Reset Tokens Table

**Table:** `password_reset_tokens`

| Column | Type | Rules |
|---|---|---|
| id | INTEGER | Primary key |
| user_id | INTEGER | Required, foreign key to users.id |
| token_hash | TEXT | Required, unique |
| expires_at | TEXT | Required |
| used_at | TEXT | Nullable |
| created_at | TEXT | Required |

Security:
- Tokens must be random and cryptographically secure.
- Store only token hashes.
- Tokens must expire and can only be used once.

## 8. Database Indexes

Create indexes for:
- users.email
- users.phone
- users.role_id
- users.status
- user_sessions.user_id
- user_sessions.expires_at
- password_reset_tokens.user_id

## 9. Important Security Rules

1. Passwords must be hashed using a modern password-hashing algorithm such as Argon2id or scrypt.
2. Never expose password hashes or session tokens through API responses.
3. Check permissions on the server for every protected operation.
4. Customers must only access their own orders, addresses, vehicles and account data.
5. Admin accounts must use appropriate access controls.
6. Record important administrative actions in audit logs.
7. Use database transactions for operations involving multiple related records.
8. Never hardcode a production administrator password.