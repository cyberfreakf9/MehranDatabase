# Migration 020 — CMS and Website Content Management

## 1. Purpose

Provide a local-first content management system for managing
the public-facing Mehran Autos website without editing source code.

The CMS will allow authorized administrators and staff to manage:

- About Us
- Privacy Policy
- Terms and Conditions
- Other informational website pages
- Frequently Asked Questions
- Homepage banners
- Promotional sections

## 2. Database Tables

This migration creates four tables:

1. cms_pages
2. cms_page_revisions
3. cms_faqs
4. cms_banners

## 3. CMS Pages

Table: cms_pages

Responsibilities:

- Store website page titles and content.
- Maintain unique URL slugs.
- Support draft, published and archived statuses.
- Store optional page excerpts.
- Store SEO metadata.
- Track page creation and modification.
- Record publishing information.
- Support soft deletion.

Content format:

- Store page content as Markdown.
- The application must safely render content.
- Never render untrusted HTML without sanitization.

SEO fields:

- seo_title
- seo_description
- canonical_url
- social_image_path

Publishing fields:

- status
- published_at
- created_by
- updated_by

## 4. Page Revisions

Table: cms_page_revisions

Responsibilities:

- Preserve previous versions of CMS pages.
- Store snapshots of page titles and content.
- Preserve SEO metadata.
- Record which user created the revision.
- Record revision timestamps.

Revision history must not be destroyed when a page is edited.

## 5. Frequently Asked Questions

Table: cms_faqs

Responsibilities:

- Store FAQ questions and answers.
- Organize FAQs using categories.
- Support display ordering.
- Support draft, published and archived statuses.
- Track creation and modification.
- Support soft deletion.

Only published and non-deleted FAQs are publicly visible.

## 6. Homepage Banners and Promotional Sections

Table: cms_banners

Responsibilities:

- Store banner titles and subtitles.
- Store banner descriptions.
- Store local image paths.
- Store destination URLs.
- Store optional button text.
- Support different website placements.
- Control display ordering.
- Support scheduled start and end dates.
- Support draft, published and archived statuses.

Possible placements:

- homepage_hero
- homepage_promotion
- homepage_middle
- homepage_bottom

Image files must be stored locally.
SQLite stores their relative file paths, not image binaries.

## 7. Status Rules

CMS pages, FAQs and banners support:

- draft
- published
- archived

Draft and archived content must not be publicly displayed.

Publishing and archiving permissions will be enforced by
the application.

## 8. Security

- Reuse the existing users table.
- Use foreign keys for user references.
- Validate all content on the server.
- Sanitize rendered Markdown content.
- Validate banner destination URLs.
- Prevent unauthorized CMS modifications.
- Record administrative changes in the existing audit logs.
- Use soft deletion where appropriate.

## 9. Local-First Storage

- No external CMS service.
- No paid database.
- No external image hosting requirement.
- Store uploaded images in the application's local uploads directory.
- Store relative image paths in SQLite.

## 10. Migration Requirements

Migration file:

database/migrations/020_cms_and_website_content_management.sql

Test file:

database/test-migration-020.js

Apply file:

database/apply-migration-020.js

Verification file:

database/verify-migration-020.js

## 11. Important Constraints

- Page slugs must be unique.
- Page revisions must reference existing pages.
- User references must use the existing users table.
- Invalid statuses must be rejected.
- Empty page titles must be rejected.
- Empty FAQ questions and answers must be rejected.
- Invalid banner date ranges must be rejected.
- Foreign key integrity must be maintained.
- Existing orders, products, customers and other records must remain unaffected.