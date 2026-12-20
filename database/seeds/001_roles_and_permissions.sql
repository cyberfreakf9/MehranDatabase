
-- =====================================================
-- Mehran Autos
-- Seed 001: Initial Roles and Permissions
-- =====================================================

-- 1. Initial Roles
INSERT OR IGNORE INTO roles (name, description)
VALUES
    ('admin', 'Full administrative access'),
    ('customer', 'Registered store customer'),
    ('staff', 'Authorized store staff');

-- 2. Initial Permissions
INSERT OR IGNORE INTO permissions (name, description)
VALUES
    ('dashboard.view', 'View dashboard'),

    ('products.view', 'View products'),
    ('products.create', 'Create products'),
    ('products.update', 'Update products'),
    ('products.delete', 'Archive products'),

    ('categories.manage', 'Manage product categories'),
    ('brands.manage', 'Manage product brands'),

    ('orders.view', 'View orders'),
    ('orders.manage', 'Manage orders'),
    ('orders.cancel', 'Cancel orders'),

    ('users.view', 'View users'),
    ('users.manage', 'Manage users'),

    ('inventory.view', 'View inventory'),
    ('inventory.manage', 'Manage inventory'),

    ('customers.view', 'View customer records'),
    ('customers.manage', 'Manage customer records'),

    ('reports.view', 'View reports'),

    ('settings.manage', 'Manage store settings'),

    ('reviews.manage', 'Moderate product reviews'),
    ('coupons.manage', 'Manage discount coupons');

-- 3. Give all permissions to admin
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
CROSS JOIN permissions
WHERE roles.name = 'admin';

-- 4. Give basic permissions to customers
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
CROSS JOIN permissions
WHERE roles.name = 'customer'
AND permissions.name IN (
    'dashboard.view',
    'orders.view',
    'products.view'
);

-- 5. Give basic operational permissions to staff
INSERT OR IGNORE INTO role_permissions (role_id, permission_id)
SELECT roles.id, permissions.id
FROM roles
CROSS JOIN permissions
WHERE roles.name = 'staff'
AND permissions.name IN (
    'dashboard.view',
    'products.view',
    'products.update',
    'orders.view',
    'orders.manage',
    'inventory.view',
    'inventory.manage',
    'customers.view'
);
