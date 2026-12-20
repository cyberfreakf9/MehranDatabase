
-- ============================================================
-- MIGRATION 020
-- CMS AND WEBSITE CONTENT MANAGEMENT
-- ============================================================

-- ------------------------------------------------------------
-- 1. CMS PAGES
-- ------------------------------------------------------------

CREATE TABLE cms_pages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    title TEXT NOT NULL
        CHECK (length(trim(title)) > 0),

    slug TEXT NOT NULL COLLATE NOCASE UNIQUE
        CHECK (length(trim(slug)) > 0),

    excerpt TEXT,

    content_markdown TEXT NOT NULL DEFAULT '',

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'archived')),

    -- SEO metadata
    seo_title TEXT,
    seo_description TEXT,
    canonical_url TEXT,
    social_image_path TEXT,

    -- Publishing
    published_at TEXT,

    -- User tracking
    created_by INTEGER,
    updated_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    deleted_at TEXT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- 2. CMS PAGE REVISIONS
-- ------------------------------------------------------------

CREATE TABLE cms_page_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    page_id INTEGER NOT NULL,

    revision_number INTEGER NOT NULL
        CHECK (revision_number > 0),

    title TEXT NOT NULL
        CHECK (length(trim(title)) > 0),

    slug TEXT NOT NULL,

    excerpt TEXT,

    content_markdown TEXT NOT NULL DEFAULT '',

    status TEXT NOT NULL
        CHECK (status IN ('draft', 'published', 'archived')),

    -- Historical SEO snapshot
    seo_title TEXT,
    seo_description TEXT,
    canonical_url TEXT,
    social_image_path TEXT,

    revision_reason TEXT,

    changed_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (page_id, revision_number),

    FOREIGN KEY (page_id)
        REFERENCES cms_pages(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (changed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- 3. CMS FAQs
-- ------------------------------------------------------------

CREATE TABLE cms_faqs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    category TEXT,

    question TEXT NOT NULL
        CHECK (length(trim(question)) > 0),

    answer_markdown TEXT NOT NULL
        CHECK (length(trim(answer_markdown)) > 0),

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'archived')),

    sort_order INTEGER NOT NULL DEFAULT 0,

    created_by INTEGER,
    updated_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    deleted_at TEXT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- 4. CMS BANNERS AND PROMOTIONAL SECTIONS
-- ------------------------------------------------------------

CREATE TABLE cms_banners (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    title TEXT NOT NULL
        CHECK (length(trim(title)) > 0),

    subtitle TEXT,

    description TEXT,

    image_path TEXT,

    link_url TEXT,

    button_text TEXT,

    placement TEXT NOT NULL
        CHECK (
            placement IN (
                'homepage_hero',
                'homepage_promotion',
                'homepage_middle',
                'homepage_bottom'
            )
        ),

    sort_order INTEGER NOT NULL DEFAULT 0,

    starts_at TEXT,
    ends_at TEXT,

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'archived')),

    created_by INTEGER,
    updated_by INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    deleted_at TEXT,

    CHECK (
        starts_at IS NULL
        OR julianday(starts_at) IS NOT NULL
    ),

    CHECK (
        ends_at IS NULL
        OR julianday(ends_at) IS NOT NULL
    ),

    CHECK (
        starts_at IS NULL
        OR ends_at IS NULL
        OR julianday(ends_at) > julianday(starts_at)
    ),

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (updated_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

-- ------------------------------------------------------------
-- 5. INDEXES
-- ------------------------------------------------------------

-- CMS pages
CREATE INDEX idx_cms_pages_slug
    ON cms_pages(slug);

CREATE INDEX idx_cms_pages_status
    ON cms_pages(status);

CREATE INDEX idx_cms_pages_published_at
    ON cms_pages(published_at);

CREATE INDEX idx_cms_pages_created_by
    ON cms_pages(created_by);

CREATE INDEX idx_cms_pages_updated_by
    ON cms_pages(updated_by);

-- Page revisions
CREATE INDEX idx_cms_page_revisions_page
    ON cms_page_revisions(page_id);

CREATE INDEX idx_cms_page_revisions_changed_by
    ON cms_page_revisions(changed_by);

CREATE INDEX idx_cms_page_revisions_created_at
    ON cms_page_revisions(created_at);

-- FAQs
CREATE INDEX idx_cms_faqs_status
    ON cms_faqs(status);

CREATE INDEX idx_cms_faqs_category
    ON cms_faqs(category);

CREATE INDEX idx_cms_faqs_sort_order
    ON cms_faqs(sort_order);

CREATE INDEX idx_cms_faqs_created_by
    ON cms_faqs(created_by);

CREATE INDEX idx_cms_faqs_updated_by
    ON cms_faqs(updated_by);

-- Banners
CREATE INDEX idx_cms_banners_placement
    ON cms_banners(placement);

CREATE INDEX idx_cms_banners_status
    ON cms_banners(status);

CREATE INDEX idx_cms_banners_sort_order
    ON cms_banners(sort_order);

CREATE INDEX idx_cms_banners_schedule
    ON cms_banners(starts_at, ends_at);

CREATE INDEX idx_cms_banners_created_by
    ON cms_banners(created_by);

CREATE INDEX idx_cms_banners_updated_by
    ON cms_banners(updated_by);

-- ============================================================
-- END OF MIGRATION 020
-- ============================================================