
const Database = require('better-sqlite3');
const fs = require('fs');
const path = require('path');

const db = new Database(':memory:');

db.pragma('foreign_keys = ON');

let passed = 0;
let failed = 0;

function pass(message) {
    passed++;
    console.log(`PASS: ${message}`);
}

function fail(message, error) {
    failed++;
    console.log(`FAIL: ${message}`);
    if (error) {
        console.log(`      ${error.message}`);
    }
}

function test(message, callback) {
    try {
        callback();
        pass(message);
    } catch (error) {
        fail(message, error);
    }
}

function expectRejected(callback) {
    let rejected = false;

    try {
        callback();
    } catch (error) {
        rejected = true;
    }

    if (!rejected) {
        throw new Error('Expected database operation to be rejected.');
    }
}

function expectAccepted(callback) {
    callback();
}

try {
    console.log('\nMIGRATION 020 TESTS');
    console.log('====================\n');

    // Minimal parent table required for isolated foreign-key tests.
    db.exec(`
        CREATE TABLE users (
            id INTEGER PRIMARY KEY AUTOINCREMENT
        );

        INSERT INTO users (id) VALUES (1);
        INSERT INTO users (id) VALUES (2);
    `);

    // Load migration SQL.
    const migrationPath = path.join(
        __dirname,
        'migrations',
        '020_cms_and_website_content_management.sql'
    );

    const migrationSQL = fs.readFileSync(migrationPath, 'utf8');

    db.exec(migrationSQL);

    pass('Migration 020 SQL executes successfully');

    // --------------------------------------------------------
    // TABLE EXISTENCE
    // --------------------------------------------------------

    const expectedTables = [
        'cms_pages',
        'cms_page_revisions',
        'cms_faqs',
        'cms_banners'
    ];

    for (const table of expectedTables) {
        test(`Table ${table} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table'
                AND name = ?
            `).get(table);

            if (!result) {
                throw new Error(`Table ${table} does not exist`);
            }
        });
    }

    // --------------------------------------------------------
    // PAGE TESTS
    // --------------------------------------------------------

    test('Valid draft page accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                INSERT INTO cms_pages (
                    title,
                    slug,
                    content_markdown,
                    created_by
                )
                VALUES (?, ?, ?, ?)
            `).run(
                'About Us',
                'about-us',
                'Welcome to Mehran Autos.',
                1
            );
        });
    });

    test('Page defaults to draft status', () => {
        const page = db.prepare(`
            SELECT status
            FROM cms_pages
            WHERE slug = ?
        `).get('about-us');

        if (page.status !== 'draft') {
            throw new Error('Default status is not draft');
        }
    });

    test('Empty page title rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_pages (title, slug)
                VALUES (?, ?)
            `).run('   ', 'empty-title');
        });
    });

    test('Empty page slug rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_pages (title, slug)
                VALUES (?, ?)
            `).run('Test Page', '   ');
        });
    });

    test('Duplicate page slug rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_pages (title, slug)
                VALUES (?, ?)
            `).run('Duplicate About', 'about-us');
        });
    });

    test('Page slug uniqueness is case-insensitive', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_pages (title, slug)
                VALUES (?, ?)
            `).run('Another About', 'ABOUT-US');
        });
    });

    test('Invalid page status rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_pages (
                    title,
                    slug,
                    status
                )
                VALUES (?, ?, ?)
            `).run('Invalid Page', 'invalid-page', 'pending');
        });
    });

    test('Valid published page accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                INSERT INTO cms_pages (
                    title,
                    slug,
                    status,
                    published_at
                )
                VALUES (?, ?, ?, ?)
            `).run(
                'Privacy Policy',
                'privacy-policy',
                'published',
                '2026-12-18 12:00:00'
            );
        });
    });

    test('Valid SEO metadata accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                UPDATE cms_pages
                SET seo_title = ?,
                    seo_description = ?,
                    canonical_url = ?,
                    social_image_path = ?
                WHERE slug = ?
            `).run(
                'Mehran Autos About Us',
                'Learn about Mehran Autos.',
                'https://example.com/about-us',
                'uploads/cms/about.jpg',
                'about-us'
            );
        });
    });

    // --------------------------------------------------------
    // PAGE REVISION TESTS
    // --------------------------------------------------------

    test('Valid page revision accepted', () => {
        const page = db.prepare(`
            SELECT id FROM cms_pages WHERE slug = ?
        `).get('about-us');

        db.prepare(`
            INSERT INTO cms_page_revisions (
                page_id,
                revision_number,
                title,
                slug,
                content_markdown,
                status,
                changed_by
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            page.id,
            1,
            'About Us',
            'about-us',
            'Previous page content.',
            'draft',
            1
        );
    });

    test('Duplicate revision number for same page rejected', () => {
        const page = db.prepare(`
            SELECT id FROM cms_pages WHERE slug = ?
        `).get('about-us');

        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_page_revisions (
                    page_id,
                    revision_number,
                    title,
                    slug,
                    content_markdown,
                    status
                )
                VALUES (?, ?, ?, ?, ?, ?)
            `).run(
                page.id,
                1,
                'About Us Copy',
                'about-us',
                'Duplicate revision.',
                'draft'
            );
        });
    });

    test('Revision referencing nonexistent page rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_page_revisions (
                    page_id,
                    revision_number,
                    title,
                    slug,
                    status
                )
                VALUES (?, ?, ?, ?, ?)
            `).run(
                99999,
                1,
                'Invalid',
                'invalid',
                'draft'
            );
        });
    });

    test('Invalid revision status rejected', () => {
        const page = db.prepare(`
            SELECT id FROM cms_pages WHERE slug = ?
        `).get('about-us');

        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_page_revisions (
                    page_id,
                    revision_number,
                    title,
                    slug,
                    status
                )
                VALUES (?, ?, ?, ?, ?)
            `).run(
                page.id,
                2,
                'Invalid Revision',
                'about-us',
                'pending'
            );
        });
    });

    // --------------------------------------------------------
    // FAQ TESTS
    // --------------------------------------------------------

    test('Valid draft FAQ accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                INSERT INTO cms_faqs (
                    category,
                    question,
                    answer_markdown,
                    created_by
                )
                VALUES (?, ?, ?, ?)
            `).run(
                'Orders',
                'How can I place an order?',
                'Browse products and add them to your cart.',
                1
            );
        });
    });

    test('FAQ defaults to draft status', () => {
        const faq = db.prepare(`
            SELECT status
            FROM cms_faqs
            WHERE question = ?
        `).get('How can I place an order?');

        if (faq.status !== 'draft') {
            throw new Error('Default FAQ status is not draft');
        }
    });

    test('Empty FAQ question rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_faqs (
                    question,
                    answer_markdown
                )
                VALUES (?, ?)
            `).run(
                '   ',
                'A valid answer.'
            );
        });
    });

    test('Empty FAQ answer rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_faqs (
                    question,
                    answer_markdown
                )
                VALUES (?, ?)
            `).run(
                'A valid question?',
                '   '
            );
        });
    });

    test('Invalid FAQ status rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_faqs (
                    question,
                    answer_markdown,
                    status
                )
                VALUES (?, ?, ?)
            `).run(
                'Invalid status?',
                'Answer.',
                'pending'
            );
        });
    });

    test('FAQ sorting accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                UPDATE cms_faqs
                SET sort_order = ?
                WHERE question = ?
            `).run(
                5,
                'How can I place an order?'
            );
        });
    });

    // --------------------------------------------------------
    // BANNER TESTS
    // --------------------------------------------------------

    test('Valid homepage hero banner accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    subtitle,
                    image_path,
                    link_url,
                    button_text,
                    placement,
                    created_by
                )
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `).run(
                'Welcome to Mehran Autos',
                'Quality Auto Spare Parts',
                'uploads/banners/hero.jpg',
                '/products',
                'Shop Now',
                'homepage_hero',
                1
            );
        });
    });

    test('Banner defaults to draft status', () => {
        const banner = db.prepare(`
            SELECT status
            FROM cms_banners
            WHERE title = ?
        `).get('Welcome to Mehran Autos');

        if (banner.status !== 'draft') {
            throw new Error('Default banner status is not draft');
        }
    });

    test('Empty banner title rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement
                )
                VALUES (?, ?)
            `).run('   ', 'homepage_hero');
        });
    });

    test('Invalid banner placement rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement
                )
                VALUES (?, ?)
            `).run('Invalid Placement', 'sidebar');
        });
    });

    test('Invalid banner status rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement,
                    status
                )
                VALUES (?, ?, ?)
            `).run(
                'Invalid Status',
                'homepage_hero',
                'pending'
            );
        });
    });

    test('Valid banner schedule accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement,
                    starts_at,
                    ends_at
                )
                VALUES (?, ?, ?, ?)
            `).run(
                'Seasonal Offer',
                'homepage_promotion',
                '2026-12-20 00:00:00',
                '2026-12-31 23:59:59'
            );
        });
    });

    test('Banner with invalid start date rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement,
                    starts_at
                )
                VALUES (?, ?, ?)
            `).run(
                'Invalid Start',
                'homepage_hero',
                'not-a-date'
            );
        });
    });

    test('Banner with invalid end date rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement,
                    ends_at
                )
                VALUES (?, ?, ?)
            `).run(
                'Invalid End',
                'homepage_hero',
                'not-a-date'
            );
        });
    });

    test('Banner ending before start rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement,
                    starts_at,
                    ends_at
                )
                VALUES (?, ?, ?, ?)
            `).run(
                'Invalid Range',
                'homepage_hero',
                '2026-12-31 00:00:00',
                '2026-12-20 00:00:00'
            );
        });
    });

    test('Banner with only start date accepted', () => {
        expectAccepted(() => {
            db.prepare(`
                INSERT INTO cms_banners (
                    title,
                    placement,
                    starts_at
                )
                VALUES (?, ?, ?)
            `).run(
                'Open End Banner',
                'homepage_middle',
                '2026-12-20 00:00:00'
            );
        });
    });

    // --------------------------------------------------------
    // FOREIGN KEY TESTS
    // --------------------------------------------------------

    test('Invalid page creator user rejected', () => {
        expectRejected(() => {
            db.prepare(`
                INSERT INTO cms_pages (
                    title,
                    slug,
                    created_by
                )
                VALUES (?, ?, ?)
            `).run(
                'Invalid User Page',
                'invalid-user-page',
                99999
            );
        });
    });

    test('Page revision prevents deletion of referenced page', () => {
        const page = db.prepare(`
            SELECT id FROM cms_pages WHERE slug = ?
        `).get('about-us');

        expectRejected(() => {
            db.prepare(`
                DELETE FROM cms_pages WHERE id = ?
            `).run(page.id);
        });
    });

    test('User deletion sets CMS user references to NULL', () => {
        db.prepare(`
            INSERT INTO cms_pages (
                title,
                slug,
                created_by,
                updated_by
            )
            VALUES (?, ?, ?, ?)
        `).run(
            'Temporary User Page',
            'temporary-user-page',
            2,
            2
        );

        db.prepare(`
            DELETE FROM users WHERE id = ?
        `).run(2);

        const page = db.prepare(`
            SELECT created_by, updated_by
            FROM cms_pages
            WHERE slug = ?
        `).get('temporary-user-page');

        if (
            page.created_by !== null ||
            page.updated_by !== null
        ) {
            throw new Error('User references were not set to NULL');
        }
    });

    // --------------------------------------------------------
    // INDEX AND INTEGRITY TESTS
    // --------------------------------------------------------

    test('All 19 expected CMS indexes exist', () => {
        const indexes = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'index'
            AND name LIKE 'idx_cms_%'
        `).all();

        if (indexes.length !== 19) {
            throw new Error(
                `Expected 19 indexes, found ${indexes.length}`
            );
        }
    });

    test('Foreign key check passes', () => {
        const violations = db.pragma('foreign_key_check');

        if (violations.length > 0) {
            throw new Error(
                JSON.stringify(violations)
            );
        }
    });

    test('SQLite integrity check passes', () => {
        const result = db.pragma('integrity_check');

        if (
            result.length !== 1 ||
            result[0].integrity_check !== 'ok'
        ) {
            throw new Error(JSON.stringify(result));
        }
    });

} catch (error) {
    fail('Migration test execution', error);
} finally {
    console.log('\n====================');
    console.log('MIGRATION 020 RESULTS');
    console.log('====================');
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log(`TOTAL:  ${passed + failed}`);

    db.close();

    if (failed > 0) {
        process.exitCode = 1;
    }
}
