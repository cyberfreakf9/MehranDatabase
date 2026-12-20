# 03 — Inventory Management

## 1. Overview

The Mehran Autos inventory system will initially support one warehouse/store location.

The system will manage stock quantities for products and product variants, track every stock movement, maintain stock history, and provide low-stock alerts.

The database should support future expansion to multiple warehouse locations without requiring a complete redesign.

### Core Rules

- Stock quantities must never be negative.
- Every stock change must have a recorded movement.
- Product variants must maintain their own stock.
- Stock adjustments must include a reason.
- Completed sales must reduce stock.
- Cancelled orders must restore reserved or deducted stock according to the order workflow.
- Stock history must not be deleted.
- Inventory operations must use database transactions.
- All stock quantities must use whole units initially.

---

## 2. Inventory Table

Table name: `inventory`

Stores the current stock quantity and stock settings for each product or product variant.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| product_id | INTEGER | Product reference |
| variant_id | INTEGER | Optional product variant reference |
| quantity | INTEGER | Current physical stock |
| reserved_quantity | INTEGER | Stock reserved for orders |
| low_stock_threshold | INTEGER | Minimum stock alert level |
| created_at | TEXT | Creation date |
| updated_at | TEXT | Last update date |

### Relationships

- One product can have one inventory record.
- One product variant can have one inventory record.
- A product's base inventory and its variant inventories are managed separately.
- A product must not have both base-product stock and variant stock used simultaneously.

### Business Rules

- `quantity` must be zero or greater.
- `reserved_quantity` must be zero or greater.
- `reserved_quantity` must never exceed `quantity`.
- Available stock = quantity − reserved_quantity.
- Inventory records must not be duplicated for the same product or variant.
- Products with variants use variant-level inventory.

---

## 3. Stock Movements Table

Table name: `stock_movements`

Records every stock increase, decrease, reservation, release, or adjustment.

### Columns

| Column | Type | Description |
|---|---|---|
| id | INTEGER | Primary key |
| inventory_id | INTEGER | Inventory reference |
| movement_type | TEXT | Type of stock movement |
| quantity_change | INTEGER | Signed quantity change |
| quantity_before | INTEGER | Quantity before movement |
| quantity_after | INTEGER | Quantity after movement |
| reference_type | TEXT | Related transaction type |
| reference_id | INTEGER | Related transaction ID |
| reason | TEXT | Explanation for movement |
| notes | TEXT | Additional information |
| created_by | INTEGER | User who performed the movement |
| created_at | TEXT | Movement date |

### Movement Types

- `purchase` — Stock received from a supplier.
- `sale` — Stock deducted for a completed sale.
- `customer_return` — Stock returned by a customer.
- `supplier_return` — Stock returned to a supplier.
- `adjustment_in` — Manual stock increase.
- `adjustment_out` — Manual stock decrease.
- `reservation` — Stock reserved for an order.
- `release` — Previously reserved stock released.

### Business Rules

- Every stock change must generate a movement record.
- Movement records must not be edited or deleted during normal operations.
- `quantity_change` must record the signed physical quantity change.
- Reservations and releases must also be recorded.
- Each movement must preserve the before-and-after quantities.
- Admin stock adjustments must include a reason.
- User information must be retained for accountability.

---

## 4. Inventory Relationships

- Each inventory record belongs to one product or one product variant.
- Each stock movement belongs to one inventory record.
- A stock movement can reference a related order, purchase, return, or adjustment.
- The user who performed a movement is linked to the users table.

---

## 5. Stock Calculation

Available stock is calculated as:

**Available Stock = Physical Quantity − Reserved Quantity**

Example:

| Item | Quantity |
|---|---:|
| Physical stock | 100 |
| Reserved stock | 15 |
| Available stock | 85 |

The storefront must display available stock rather than physical stock.

---

## 6. Low Stock Alerts

The admin dashboard should identify products whose available stock has reached or fallen below the configured low-stock threshold.

Example:

| Product | Available Stock | Threshold | Status |
|---|---:|---:|---|
| Engine Oil 1L | 4 | 10 | Low Stock |
| Air Filter | 25 | 5 | In Stock |
| Oil Filter | 0 | 5 | Out of Stock |

Low-stock thresholds are configurable for each inventory record.

---

## 7. Admin Inventory Features

The admin dashboard should support:

- View all inventory.
- Search products by name or SKU.
- View product and variant stock separately.
- Receive new stock.
- Record supplier returns.
- Adjust stock manually.
- Record reasons for stock adjustments.
- View stock movement history.
- Filter movements by type and date.
- Identify low-stock products.
- Identify out-of-stock products.
- View available, reserved, and physical quantities.

---

## 8. Inventory Security

- Only authorized staff or administrators can modify inventory.
- Customers cannot access inventory administration.
- Stock changes must be performed on the server.
- Stock updates must use database transactions.
- The system must prevent negative stock.
- Every stock change must have an audit record.
- Inventory records must not be permanently deleted while referenced by stock history.

---

## 9. Future Expansion

The initial version supports one warehouse/store location.

The architecture should allow future support for:

- Multiple warehouses.
- Warehouse transfers.
- Location-specific stock quantities.
- Stock transfer history.
- Warehouse-level reporting.

These features will be added in a future migration when required.

---

## 10. Storefront Requirements

The storefront should:

- Display available stock.
- Show out-of-stock status.
- Prevent customers from ordering unavailable quantities.
- Validate stock again during checkout.
- Update inventory safely after successful order processing.
- Release reserved stock when an order is cancelled, according to the order workflow.

---

## 11. Database Tables Summary

| Table | Purpose |
|---|---|
| inventory | Current product and variant stock |
| stock_movements | Complete stock movement history |

**Total new tables: 2**