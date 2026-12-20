# Migration 019 — Product Questions & Answers

## 1. Purpose

Introduce a product Questions & Answers (Q&A) system for Mehran Autos. Customers can ask questions about products, and administrators or staff can provide official answers.

This module is separate from product reviews and ratings.

## 2. Database Tables

### 2.1 `product_questions`

Stores customer questions about products.

Fields:

- `id` — Primary key.
- `product_id` — References `products(id)`.
- `customer_id` — References `users(id)`.
- `question_text` — Customer's question.
- `status` — `pending`, `approved`, `rejected`, or `archived`.
- `moderated_by` — Admin or staff user who last moderated the question; nullable.
- `moderated_at` — Last moderation timestamp; nullable.
- `created_at` — Creation timestamp.
- `updated_at` — Last update timestamp.
- `deleted_at` — Soft-delete timestamp; nullable.

Rules:

- Only registered customers can submit questions.
- A question must contain non-whitespace text.
- Questions must belong to an existing product.
- Questions are pending moderation by default.
- Only approved and non-deleted questions are publicly visible.
- Customers can edit their own questions subject to application authorization.
- Customers can request deletion; historical records are preserved.

### 2.2 `product_question_answers`

Stores official answers to customer questions.

Fields:

- `id` — Primary key.
- `question_id` — References `product_questions(id)`.
- `answered_by` — Admin or staff user who submitted the answer.
- `answer_text` — Official answer.
- `status` — `pending`, `approved`, `rejected`, or `archived`.
- `moderated_by` — Admin or staff user who last moderated the answer; nullable.
- `moderated_at` — Last moderation timestamp; nullable.
- `created_at` — Creation timestamp.
- `updated_at` — Last update timestamp.
- `deleted_at` — Soft-delete timestamp; nullable.

Rules:

- Only administrators and authorized staff can submit official answers.
- Each question can have one active official answer.
- Answers are pending moderation by default.
- Only approved answers attached to approved questions are publicly visible.
- Editing an answer must be recorded in the event history.
- An answer cannot be publicly displayed if it or its question is deleted, rejected, or archived.

### 2.3 `product_question_events`

Records important Q&A actions for traceability.

Fields:

- `id` — Primary key.
- `question_id` — References `product_questions(id)`.
- `answer_id` — References `product_question_answers(id)`; nullable.
- `actor_user_id` — User who performed the action; nullable for system actions.
- `event_type` — Action type.
- `old_status` — Previous status; nullable.
- `new_status` — New status; nullable.
- `event_details` — Optional JSON details.
- `created_at` — Event timestamp.

Event examples:

- `question_submitted`
- `question_edited`
- `question_approved`
- `question_rejected`
- `question_archived`
- `question_deleted`
- `answer_submitted`
- `answer_edited`
- `answer_approved`
- `answer_rejected`
- `answer_archived`
- `answer_deleted`

Rules:

- Events are historical records and must not be physically deleted through normal application operations.
- Event details must not contain passwords, authentication tokens, or other secrets.

### 2.4 `product_question_helpful_votes`

Stores customer votes indicating whether an official answer was helpful.

Fields:

- `id` — Primary key.
- `answer_id` — References `product_question_answers(id)`.
- `customer_id` — References `users(id)`.
- `created_at` — Vote timestamp.

Rules:

- One customer can vote once per answer.
- Duplicate votes are prevented by a unique constraint.
- Only authenticated customers can vote.
- Votes are accepted only for approved, publicly visible answers.
- The application must prevent voting on deleted, rejected, or archived answers.

## 3. Status Rules

Questions and answers support:

- `pending`
- `approved`
- `rejected`
- `archived`

New questions and answers default to `pending`.

Only approved questions and answers are displayed publicly.

## 4. Permissions

### Customers

- Submit questions.
- View publicly approved questions and answers.
- Edit their own questions, subject to application rules.
- Request deletion of their own questions.
- Mark approved answers as helpful.

### Staff

- View questions requiring moderation.
- Submit official answers.
- Moderate questions and answers only when authorized.

### Administrators

- Manage all questions and answers.
- Approve, reject, or archive content.
- Review Q&A event history.
- Manage moderation permissions.

All authorization must be enforced by the application on the server, not by trusting client-side controls.

## 5. Data Integrity and Security

- Use foreign keys for relationships.
- Enable and respect SQLite foreign-key enforcement.
- Use appropriate indexes for product, customer, status, answer, and event lookups.
- Prevent duplicate votes.
- Use soft deletion where historical records must be preserved.
- Preserve question and answer history.
- Validate all user input on the server.
- Use transactions for operations involving multiple related records.
- Do not expose private customer information publicly.

## 6. Notifications

The existing notifications module (Migration 010) can be reused.

The application may notify customers when:

- Their question is approved or rejected.
- An official answer is published.
- Their question receives an answer.

Do not create a separate notifications table.

## 7. Admin Dashboard Requirements

The Q&A management interface should eventually support:

- Pending questions.
- Approved questions.
- Rejected questions.
- Archived questions.
- Answer submission and editing.
- Moderation actions.
- Search by product or question.
- Q&A event history.
- Helpful vote counts.

## 8. Customer Storefront Requirements

The product detail page should eventually support:

- A Questions & Answers section.
- Approved customer questions.
- Official answers.
- Helpful vote counts.
- A question submission form for authenticated customers.

## 9. Migration Scope

This migration creates only the database structures and indexes.

It does not implement:

- Frontend pages.
- API routes.
- Notification delivery.
- Admin dashboard screens.
- Customer dashboard screens.
- Automatic moderation.

These will be implemented later in the application.

## 10. Acceptance Criteria

- All four tables are created successfully.
- Foreign keys are valid.
- Invalid statuses are rejected.
- Empty questions and answers are rejected.
- Duplicate helpful votes are rejected.
- Question and answer relationships are enforced.
- Event history supports question and answer actions.
- Required indexes exist.
- Existing migrations and database records remain intact.
- SQLite integrity checks pass.