
# 15. Product Reviews and Ratings

## 1. Overview

This module allows registered customers to submit product ratings and reviews.

Both customers who purchased a product and customers who have never purchased it may submit reviews.

Reviews must be approved by an administrator before appearing publicly.

Verified purchase status is determined by the system using actual order and shipment records. Customers cannot assign themselves a verified status.

## 2. Main Features

- Product ratings from 1 to 5 stars.
- Optional review title.
- Optional written review.
- Optional review photographs.
- Verified Purchase and Unverified Purchase labels.
- Admin review moderation.
- Customer editing of their own reviews.
- Helpful votes from customers.
- Review status history.
- Product rating summaries based on approved reviews.
- Soft deletion to preserve review history.

## 3. Product Reviews Table

Table: `product_reviews`

Purpose: Store each customer's review of a product.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| product_id | INTEGER | Reviewed product |
| user_id | INTEGER | Review author |
| rating | INTEGER | Rating from 1 to 5 |
| title | TEXT | Optional review title |
| review_text | TEXT | Optional review content |
| status | TEXT | Moderation status |
| created_at | TEXT | Creation timestamp |
| updated_at | TEXT | Last update timestamp |
| approved_at | TEXT | Approval timestamp |
| approved_by | INTEGER | Admin who approved |
| deleted_at | TEXT | Soft deletion timestamp |

Rules:

- One review per customer per product.
- Rating is required and must be between 1 and 5.
- Review title and review text are optional.
- A review must contain at least a rating.
- A customer must be authenticated.
- Only the review owner may edit their review.
- Product and user records must exist.
- Reviews are not physically deleted.

Moderation statuses:

- pending
- approved
- rejected
- hidden

New reviews always start as `pending`.

Editing an approved review returns it to `pending` for reapproval.

Rejected and hidden reviews are not publicly displayed.

## 4. Verified Purchase Logic

Verified purchase status will be calculated by the application using existing database records.

A review qualifies as Verified Purchase when all conditions are satisfied:

1. The order belongs to the review author.
2. The product exists in the order's order_items.
3. A shipment_items record connects that order item to a shipment.
4. That shipment has `shipment_status = 'delivered'`.

Relevant existing tables:

- users
- orders
- order_items
- shipments
- shipment_items

Important rules:

- A customer does not need to have purchased a product to submit a review.
- Customers without a qualifying delivered purchase display as Unverified Purchase.
- Customers cannot submit or modify a verified-purchase flag.
- The application calculates this status from actual database records.
- Partial shipments are supported: delivery of at least one quantity of the product qualifies.
- A later product return does not automatically remove the Verified Purchase label.

No separate customer-controlled verified-purchase field will be stored.

## 5. Review Images Table

Table: `review_images`

Purpose: Store references to customer-uploaded review photographs.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| review_id | INTEGER | Related review |
| image_path | TEXT | Local image storage path |
| original_filename | TEXT | Original filename |
| mime_type | TEXT | Validated image MIME type |
| file_size_bytes | INTEGER | Image size |
| sort_order | INTEGER | Display order |
| created_at | TEXT | Upload timestamp |

Rules:

- One review may have multiple images.
- Images are stored as files, not database BLOBs.
- The database stores their file references and metadata.
- Image validation and upload limits are enforced by the application.
- Deleting a review must not cause an uncontrolled loss of image files.
- File cleanup is handled safely by application logic.

## 6. Helpful Votes Table

Table: `review_helpful_votes`

Purpose: Allow customers to mark reviews as helpful.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| review_id | INTEGER | Reviewed entry |
| user_id | INTEGER | Customer voting |
| created_at | TEXT | Vote timestamp |

Rules:

- Only authenticated customers may vote.
- One vote per customer per review.
- A customer cannot vote on their own review.
- Duplicate votes are prevented by a unique constraint.
- Helpful vote counts are calculated from this table.
- Customers cannot vote on their own reviews.

## 7. Review Events Table

Table: `review_events`

Purpose: Preserve an immutable record of review moderation and important review actions.

Proposed columns:

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| review_id | INTEGER | Related review |
| actor_user_id | INTEGER | User performing the action |
| event_type | TEXT | Action performed |
| previous_status | TEXT | Previous status |
| new_status | TEXT | New status |
| note | TEXT | Optional administrative note |
| created_at | TEXT | Event timestamp |

Possible event types:

- review_submitted
- review_edited
- review_approved
- review_rejected
- review_hidden
- review_restored
- review_deleted

Rules:

- Events are append-only.
- Existing events cannot be updated or deleted.
- Customer and administrator actions are recorded.
- Actor references must be valid when supplied.
- Review events are retained for audit purposes.

## 8. Review Moderation

Customer workflow:

1. Customer submits a review.
2. Review is saved with pending status.
3. Review does not appear publicly.
4. Administrator reviews the submission.
5. Administrator approves or rejects it.
6. Approved review becomes publicly visible.

Administrator actions:

- View pending reviews.
- Approve reviews.
- Reject reviews.
- Hide previously approved reviews.
- Restore hidden reviews.
- View review history.
- View review photographs.

Editing an approved review sends it back to pending moderation.

## 9. Product Rating Calculations

Product ratings are calculated using approved, non-deleted reviews only.

The application calculates:

- Average rating.
- Total approved reviews.
- Number of 5-star reviews.
- Number of 4-star reviews.
- Number of 3-star reviews.
- Number of 2-star reviews.
- Number of 1-star reviews.

Pending, rejected, hidden, and deleted reviews are excluded.

Rating summaries will initially be calculated from the review records rather than stored as duplicated product values.

Performance optimization can be introduced later if required.

## 10. Security and Data Integrity

- Review ownership is checked on the server.
- User identity is obtained from the authenticated session.
- Customers cannot submit another user's ID.
- Customers cannot assign verified-purchase status.
- Review moderation is restricted to authorized administrators.
- Helpful votes are protected against duplicates and self-voting.
- Foreign keys protect review relationships.
- Reviews and review events are retained appropriately.
- Uploaded images are validated by the application.
- Database queries use parameterized statements.

## 11. Migration

Migration file:

`database/migrations/015_product_reviews_and_ratings.sql`

Migration version:

`015_product_reviews_and_ratings`

Expected new tables:

1. product_reviews
2. review_images
3. review_helpful_votes
4. review_events

Migration must be tested before application to the main database.

## 12. Verification Requirements

The migration test must verify:

- All four tables are created.
- Required foreign keys work.
- Ratings outside 1–5 are rejected.
- Invalid moderation statuses are rejected.
- Duplicate customer/product reviews are rejected.
- Multiple images can belong to one review.
- Duplicate helpful votes are rejected.
- Self-voting is rejected.
- Invalid review references are rejected.
- Review events cannot be updated or deleted.
- Foreign key checks pass.
- Verified purchase is determined using delivered shipment records in application logic.

## 13. Important Design Decisions

- Purchasers and non-purchasers may submit reviews.
- Verified status is system-calculated.
- Admin approval is required for public display.
- One review per customer per product.
- Customers may edit their own reviews.
- Review images are stored outside SQLite.
- Helpful votes are limited to one per customer per review.
- Product rating summaries use approved reviews only.
- Reviews use soft deletion.
- No fake review data will be seeded.
