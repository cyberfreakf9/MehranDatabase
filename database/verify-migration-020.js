
const Database = require('better-sqlite3');
const path = require('path');

const databasePath = path.join(
    __dirname,
    'mehranautos.db'
);

const db = new Database(databasePath, {
    readonly: true
});

let passed = 0;
let failed = 0;

function check(message, condition) {
    if (condition) {
        passed++;
        console.log(`PASS: ${message}`);
    } else {
        failed++;
        console.log(`FAIL: ${message}`);
    }
}

function verifyTable(tableName, expectedColumns) {
    const table = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name = ?
    `).get(tableName);

    check(`Table ${tableName} exists`, Boolean(table));

    if (!table) return;

    const columns = db.prepare(`
        PRAGMA table_info("${tableName}")
    `).all();

    for (const column of expectedColumns) {
        check(
            `${tableName}.${column} column exists`,
            columns.some(item => item.name === column)
        );
    }
}

try {
    console.log('\nMIGRATION 020 VERIFICATION');
    console.log('============================\n');

    // --------------------------------------------------------
    // 1. MIGRATION HISTORY
    // --------------------------------------------------------

    const migration = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        WHERE version = ?
    `).get('020_cms_and_website_content_management');

    check(
        'Migration 020 recorded in schema_migrations',
        Boolean(migration)
    );

    if (migration) {
        console.log('\nMIGRATION RECORD:');
        console.table([migration]);
    }

    // --------------------------------------------------------
    // 2. CMS PAGES
    // --------------------------------------------------------

    console.log('\n========== CMS PAGES ==========\n');

    verifyTable('cms_pages', [
        'id',
        'title',
        'slug',
        'excerpt',
        'content_markdown',
        'status',
        'seo_title',
        'seo_description',
        'canonical_url',
        'social_image_path',
        'published_at',
        'created_by',
        'updated_by',
        'created_at',
        'updated_at',
        'deleted_at'
    ]);

    // --------------------------------------------------------
    // 3. CMS PAGE REVISIONS
    // --------------------------------------------------------

    console.log('\n========== CMS PAGE REVISIONS ==========\n');

    verifyTable('cms_page_revisions', [
        'id',
        'page_id',
        'revision_number',
        'title',
        'slug',
        'excerpt',
        'content_markdown',
        'status',
        'seo_title',
        'seo_description',
        'canonical_url',
        'social_image_path',
        'revision_reason',
        'changed_by',
        'created_at'
    ]);

    // --------------------------------------------------------
    // 4. CMS FAQS
    // --------------------------------------------------------

    console.log('\n========== CMS FAQS ==========\n');

    verifyTable('cms_faqs', [
        'id',
        'category',
        'question',
        'answer_markdown',
        'status',
        'sort_order',
        'created_by',
        'updated_by',
        'created_at',
        'updated_at',
        'deleted_at'
    ]);

    // --------------------------------------------------------
    // 5. CMS BANNERS
    // --------------------------------------------------------

    console.log('\n========== CMS BANNERS ==========\n');

    verifyTable('cms_banners', [
        'id',
        'title',
        'subtitle',
        'description',
        'image_path',
        'link_url',
        'button_text',
        'placement',
        'sort_order',
        'starts_at',
        'ends_at',
        'status',
        'created_by',
        'updated_by',
        'created_at',
        'updated_at',
        'deleted_at'
    ]);

    // --------------------------------------------------------
    // 6. INDEX VERIFICATION
    // --------------------------------------------------------

    console.log('\n========== INDEXES ==========\n');

    const expectedIndexes = [
        'idx_cms_pages_slug',
        'idx_cms_pages_status',
        'idx_cms_pages_published_at',
        'idx_cms_pages_created_by',
        'idx_cms_pages_updated_by',

        'idx_cms_page_revisions_page',
        'idx_cms_page_revisions_changed_by',
        'idx_cms_page_revisions_created_at',

        'idx_cms_faqs_status',
        'idx_cms_faqs_category',
        'idx_cms_faqs_sort_order',
        'idx_cms_faqs_created_by',
        'idx_cms_faqs_updated_by',

        'idx_cms_banners_placement',
        'idx_cms_banners_status',
        'idx_cms_banners_sort_order',
        'idx_cms_banners_schedule',
        'idx_cms_banners_created_by',
        'idx_cms_banners_updated_by'
    ];

    const actualIndexes = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'index'
        AND name LIKE 'idx_cms_%'
        ORDER BY name
    `).all().map(item => item.name);

    for (const index of expectedIndexes) {
        check(
            `Index ${index} exists`,
            actualIndexes.includes(index)
        );
    }

    check(
        'Exactly 19 CMS indexes exist',
        actualIndexes.length === 19
    );

    // --------------------------------------------------------
    // 7. FOREIGN KEY VERIFICATION
    // --------------------------------------------------------

    console.log('\n========== FOREIGN KEYS ==========\n');

    const expectedForeignKeys = {
        cms_pages: [
            'created_by',
            'updated_by'
        ],
        cms_page_revisions: [
            'page_id',
            'changed_by'
        ],
        cms_faqs: [
            'created_by',
            'updated_by'
        ],
        cms_banners: [
            'created_by',
            'updated_by'
        ]
    };

    for (const [table, expectedColumns] of Object.entries(
        expectedForeignKeys
    )) {
        const foreignKeys = db.prepare(`
            PRAGMA foreign_key_list("${table}")
        `).all();

        for (const column of expectedColumns) {
            check(
                `${table} foreign key ${column} exists`,
                foreignKeys.some(item => item.from === column)
            );
        }
    }

    // --------------------------------------------------------
    // 8. TABLE COUNTS
    // --------------------------------------------------------

    console.log('\n========== DATABASE TABLE COUNT ==========\n');

    const tables = db.prepare(`
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
        AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all();

    console.log('TOTAL TABLES:', tables.length);

    check(
        'Database contains 72 tables',
        tables.length === 72
    );

    // --------------------------------------------------------
    // 9. FOREIGN KEY INTEGRITY
    // --------------------------------------------------------

    console.log('\n========== FOREIGN KEY INTEGRITY ==========\n');

    const foreignKeyErrors = db.pragma(
        'foreign_key_check'
    );

    check(
        'No foreign key violations',
        foreignKeyErrors.length === 0
    );

    if (foreignKeyErrors.length > 0) {
        console.table(foreignKeyErrors);
    }

    // --------------------------------------------------------
    // 10. SQLITE INTEGRITY
    // --------------------------------------------------------

    console.log('\n========== SQLITE INTEGRITY ==========\n');

    const integrity = db.pragma(
        'integrity_check'
    );

    const integrityOK =
        integrity.length === 1 &&
        integrity[0].integrity_check === 'ok';

    check(
        'SQLite integrity check returns OK',
        integrityOK
    );

    if (!integrityOK) {
        console.table(integrity);
    }

    // --------------------------------------------------------
    // 11. FINAL RESULTS
    // --------------------------------------------------------

    console.log('\n============================');
    console.log('MIGRATION 020 RESULTS');
    console.log('============================');

    console.log('PASSED:', passed);
    console.log('FAILED:', failed);
    console.log('TOTAL:', passed + failed);

    if (failed === 0) {
        console.log('\nMIGRATION 020 VERIFICATION: SUCCESS');
    } else {
        console.log('\nMIGRATION 020 VERIFICATION: FAILED');
    }

} catch (error) {
    console.error('\nVERIFICATION ERROR:');
    console.error(error);
    failed++;
} finally {
    db.close();

    if (failed > 0) {
        process.exitCode = 1;
    }
}
