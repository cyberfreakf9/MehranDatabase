const Database = require('better-sqlite3');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

console.log('\nEXISTING ROLES:');
console.table(db.prepare(`
    SELECT id, name
    FROM roles
    ORDER BY id
`).all());

console.log('\nPERMISSION COUNTS BY ROLE:');
console.table(db.prepare(`
    SELECT
        r.id AS role_id,
        r.name AS role_name,
        COUNT(rp.permission_id) AS permission_count
    FROM roles r
    LEFT JOIN role_permissions rp ON rp.role_id = r.id
    GROUP BY r.id, r.name
    ORDER BY r.id
`).all());

db.close();
