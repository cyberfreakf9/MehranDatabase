const Database = require('better-sqlite3');
const fs = require('fs');

const db = new Database('database/mehranautos.db', {
    readonly: true
});

const names = [
    'users',
    'roles',
    'permissions',
    'role_permissions',
    'admin_audit_logs',
    'schema_migrations'
];

let output = 'MIGRATION 026 - ACCESS AND AUDIT INSPECTION\n';
output += '============================================\n';

for (const name of names) {
    const row = db.prepare(`
        SELECT sql
        FROM sqlite_master
        WHERE type = 'table' AND name = ?
    `).get(name);

    output += `\n========== ${name} ==========\n`;
    output += row ? row.sql : 'TABLE NOT FOUND';
    output += '\n';
}

output += '\n========== EXISTING PERMISSIONS ==========\n';

const permissionTable = db.prepare(`
    SELECT 1
    FROM sqlite_master
    WHERE type = 'table' AND name = 'permissions'
`).get();

if (permissionTable) {
    const columns = db.prepare(`
        PRAGMA table_info(permissions)
    `).all();

    const rows = db.prepare(`
        SELECT * FROM permissions
        ORDER BY id
    `).all();

    output += JSON.stringify({ columns, rows }, null, 2);
} else {
    output += 'Permissions table not found.';
}

fs.writeFileSync(
    'database/migration-026-access-inspection.txt',
    output,
    'utf8'
);

db.close();

console.log('MIGRATION 026 ACCESS INSPECTION COMPLETE');
console.log('Saved: database/migration-026-access-inspection.txt');
