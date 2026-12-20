# 04 — Shopping Cart and Wishlist

## 1. Overview

The Mehran Autos shopping system will allow customers to add products and variants to a shopping cart, update quantities, remove items, and save products to a wishlist.

The system will support both guest customers and registered customers.

### Core Features

- Add products to cart.
- Add product variants to cart.
- Update item quantities.
- Remove individual cart items.
- Clear the entire cart.
- Save cart items between visits.
- Support guest shopping carts.
- Transfer guest cart items to a customer account after login.
- Add products to wishlist.
- Remove products from wishlist.
- Move wishlist products to cart.
- Validate current product prices and stock on the server.

---

## 2. Shopping Carts Table

Table name: `shopping_carts`

Stores shopping cart information.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| user_id | INTEGER | Customer account, nullable for guests |
| session_token_hash | TEXT | Hashed guest session token |
| status | TEXT | Cart status |
| created_at | TEXT | Creation date |
| updated_at | TEXT | Last update date |
| expires_at | TEXT | Optional expiration date |

### Business Rules

- Registered customers have carts linked to their user account.
- Guest customers have carts linked to a hashed session token.
- Guest session tokens must never be stored in plaintext.
- A cart must belong to either a registered user or a guest session.
- A customer should have only one active cart.
- Expired guest carts can be cleaned up.
- Completed checkouts must not remain active carts.

### Cart Status

- `active`
- `converted`
- `abandoned`

---

## 3. Shopping Cart Items Table

Table name: `shopping_cart_items`

Stores products and quantities inside each cart.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| cart_id | INTEGER | Shopping cart reference |
| product_id | INTEGER | Product reference |
| variant_id | INTEGER | Optional variant reference |
| quantity | INTEGER | Requested quantity |
| added_at | TEXT | Date added |
| updated_at | TEXT | Last update date |

### Business Rules

- Each item belongs to one shopping cart.
- A cart item must reference either a product or a product variant.
- Quantity must be greater than zero.
- Duplicate products or variants should not create duplicate cart lines.
- Adding an existing item should increase its quantity.
- Product and variant ownership must be validated.
- Archived or unavailable products cannot be checked out.
- Current prices must be retrieved from the database during checkout.

---

## 4. Wishlists Table

Table name: `wishlists`

Stores customer wishlist information.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| user_id | INTEGER | Customer reference |
| name | TEXT | Wishlist name |
| created_at | TEXT | Creation date |
| updated_at | TEXT | Last update date |

### Business Rules

- A wishlist belongs to one registered customer.
- A customer can have multiple wishlists.
- A default wishlist should be created for each customer.
- Wishlist ownership must be checked on the server.
- Customers must not access another customer's wishlist.

---

## 5. Wishlist Items Table

Table name: `wishlist_items`

Stores products saved by customers.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| wishlist_id | INTEGER | Wishlist reference |
| product_id | INTEGER | Product reference |
| variant_id | INTEGER | Optional variant reference |
| added_at | TEXT | Date added |

### Business Rules

- Each item belongs to one wishlist.
- A wishlist item must reference either a product or a product variant.
- The same product or variant cannot be duplicated in one wishlist.
- A product variant must belong to the referenced product.
- Customers can remove wishlist items.
- Customers can move wishlist products into their cart.
- Wishlist history should be retained where required.

---

## 6. Guest Cart and Customer Login

The system must support guest shopping without requiring account registration.

### Guest Cart

- Create a secure random guest session token.
- Store only its cryptographic hash in SQLite.
- Associate cart items with the guest cart.
- Keep the guest cart available while the session remains valid.

### After Login

When a guest customer logs in:

1. Find the guest cart using the session token hash.
2. Find or create the customer's active cart.
3. Merge matching products and variants.
4. Add quantities together.
5. Validate products and variants.
6. Prevent invalid or unavailable products from being checked out.
7. Mark the guest cart as converted.
8. Clear the guest session association.

---

## 7. Price and Stock Validation

The cart must not be treated as a trusted price or stock record.

### Price Rules

- Do not store authoritative product prices in cart items.
- Retrieve the current product price from the database.
- Apply valid variant price adjustments.
- Calculate the final price on the server.
- Recalculate totals during checkout.
- Never trust prices submitted by the browser.

### Stock Rules

- Check available stock before adding or increasing quantities.
- Recheck stock during checkout.
- Prevent orders exceeding available stock.
- Do not reserve stock simply because an item was added to the cart.
- Stock reservation will happen through the order workflow.

---

## 8. Customer Dashboard Requirements

The customer dashboard should support:

- View active cart.
- Update quantities.
- Remove cart items.
- Clear cart.
- View wishlist.
- Create and rename wishlists.
- Remove wishlist products.
- Move wishlist products to cart.
- View current product availability.
- View current prices.
- Continue shopping.
- Proceed to checkout.

---

## 9. Security Requirements

- Generate guest tokens using cryptographically secure randomness.
- Store only token hashes.
- Validate cart ownership on the server.
- Validate wishlist ownership on the server.
- Prevent customers from accessing other customers' carts.
- Validate all product and variant relationships.
- Validate quantities on the server.
- Calculate prices on the server.
- Use database transactions for cart merging.
- Use prepared SQL statements.
- Never trust browser-submitted stock or price values.

---

## 10. Database Tables Summary

| Table | Purpose |
|---|---|
| shopping_carts | Guest and customer carts |
| shopping_cart_items | Products and variants in carts |
| wishlists | Customer wishlists |
| wishlist_items | Products saved in wishlists |

**Total new tables: 4**