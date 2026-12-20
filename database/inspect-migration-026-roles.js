const Database = require('better-sqlite3');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

console.log('\n========== EXISTING ROLES ==========');
console.table(
    db.prepare(`
        SELECT id, name, description
        FROM roles
        ORDER BY id
    `).all()
);

console.log('\n========== ROLE PERMISSION COUNTS ==========');
console.table(
    db.prepare(`
        SELECT
            r.id AS role_id,
            r.name AS role_name,
            COUNT(rp.permission_id) AS permission_count
        FROM roles r
        LEFT JOIN role_permissions rp
            ON rp.role_id = r.id
        GROUP BY r.id, r.name
        ORDER BY r.id
    `).all()
);

console.log('\n========== EXISTING ROLE PERMISSIONS ==========');
console.table(
    db.prepare(`
        SELECT
            r.name AS role_name,
            p.name AS permission_name
        FROM role_permissions rp
        INNER JOIN roles r ON r.id = rp.role_id
        INNER JOIN permissions p ON p.id = rp.permission_id
        ORDER BY r.id, p.id
    `).all()
);

db.close();
