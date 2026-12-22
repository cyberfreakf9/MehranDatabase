const fs = require('fs');

const file = 'database/migrations/026_financial_accounting_foundation.sql';
let sql = fs.readFileSync(file, 'utf8');

if (sql.includes('trg_supplier_bills_validate_approval')) {
    throw new Error('Supplier bill safeguards already exist. No changes made.');
}

const triggers = `


-- ============================================================
-- SECTION 2D: SUPPLIER BILL SAFEGUARDS
-- ============================================================


-- Bills must be created as drafts.
CREATE TRIGGER trg_supplier_bills_insert_draft_only
BEFORE INSERT ON supplier_bills
WHEN NEW.status <> 'draft'
BEGIN
    SELECT RAISE(ABORT, 'Supplier bills must be created as drafts');
END;


-- Currency codes must contain exactly three characters.
CREATE TRIGGER trg_supplier_bills_validate_currency_insert
BEFORE INSERT ON supplier_bills
WHEN length(trim(NEW.currency_code)) <> 3
BEGIN
    SELECT RAISE(ABORT, 'Supplier bill currency must be a three-character code');
END;


CREATE TRIGGER trg_supplier_bills_validate_currency_update
BEFORE UPDATE OF currency_code ON supplier_bills
WHEN length(trim(NEW.currency_code)) <> 3
BEGIN
    SELECT RAISE(ABORT, 'Supplier bill currency must be a three-character code');
END;


-- Only draft bills may be edited.
CREATE TRIGGER trg_supplier_bills_prevent_update_after_finalization
BEFORE UPDATE ON supplier_bills
WHEN OLD.status <> 'draft'
BEGIN
    SELECT RAISE(ABORT, 'Finalized supplier bills cannot be modified');
END;


-- Bills are retained for audit purposes.
CREATE TRIGGER trg_supplier_bills_prevent_delete
BEFORE DELETE ON supplier_bills
BEGIN
    SELECT RAISE(ABORT, 'Supplier bills cannot be deleted');
END;


-- A bill can only be approved or voided from draft.
CREATE TRIGGER trg_supplier_bills_validate_status_transition
BEFORE UPDATE OF status ON supplier_bills
WHEN NEW.status <> OLD.status
 AND NOT (
     OLD.status = 'draft'
     AND NEW.status IN ('approved', 'voided')
 )
BEGIN
    SELECT RAISE(ABORT, 'Invalid supplier bill status transition');
END;


-- ------------------------------------------------------------
-- BILL ITEM INSERT VALIDATION
-- ------------------------------------------------------------

CREATE TRIGGER trg_supplier_bill_items_validate_insert
BEFORE INSERT ON supplier_bill_items
BEGIN

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM supplier_bills AS bill
            WHERE bill.id = NEW.supplier_bill_id
              AND bill.status = 'draft'
        )
        THEN RAISE(ABORT, 'Bill items can only be added to draft bills')
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM goods_receipt_items AS item
            JOIN goods_receipts AS receipt
              ON receipt.id = item.goods_receipt_id
             AND receipt.purchase_order_id = item.purchase_order_id
            JOIN purchase_orders AS po
              ON po.id = receipt.purchase_order_id
             AND po.supplier_id = receipt.supplier_id
            JOIN supplier_bills AS bill
              ON bill.id = NEW.supplier_bill_id
            WHERE item.id = NEW.goods_receipt_item_id
              AND receipt.status = 'completed'
              AND receipt.supplier_id = bill.supplier_id
              AND po.currency_code = bill.currency_code
        )
        THEN RAISE(
            ABORT,
            'Bill item requires a completed receipt from the same supplier and currency'
        )
    END;

    SELECT CASE
        WHEN NEW.quantity_billed > (
            SELECT item.quantity_accepted
            FROM goods_receipt_items AS item
            WHERE item.id = NEW.goods_receipt_item_id
        )
        THEN RAISE(
            ABORT,
            'Billed quantity cannot exceed accepted receipt quantity'
        )
    END;

END;


-- ------------------------------------------------------------
-- BILL ITEM UPDATE VALIDATION
-- ------------------------------------------------------------

CREATE TRIGGER trg_supplier_bill_items_validate_update
BEFORE UPDATE ON supplier_bill_items
BEGIN

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM supplier_bills AS bill
            WHERE bill.id = OLD.supplier_bill_id
              AND bill.status = 'draft'
        )
        THEN RAISE(ABORT, 'Only draft bill items can be modified')
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM supplier_bills AS bill
            WHERE bill.id = NEW.supplier_bill_id
              AND bill.status = 'draft'
        )
        THEN RAISE(ABORT, 'Bill items can only belong to draft bills')
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM goods_receipt_items AS item
            JOIN goods_receipts AS receipt
              ON receipt.id = item.goods_receipt_id
             AND receipt.purchase_order_id = item.purchase_order_id
            JOIN purchase_orders AS po
              ON po.id = receipt.purchase_order_id
             AND po.supplier_id = receipt.supplier_id
            JOIN supplier_bills AS bill
              ON bill.id = NEW.supplier_bill_id
            WHERE item.id = NEW.goods_receipt_item_id
              AND receipt.status = 'completed'
              AND receipt.supplier_id = bill.supplier_id
              AND po.currency_code = bill.currency_code
        )
        THEN RAISE(
            ABORT,
            'Bill item requires a completed receipt from the same supplier and currency'
        )
    END;

    SELECT CASE
        WHEN NEW.quantity_billed > (
            SELECT item.quantity_accepted
            FROM goods_receipt_items AS item
            WHERE item.id = NEW.goods_receipt_item_id
        )
        THEN RAISE(
            ABORT,
            'Billed quantity cannot exceed accepted receipt quantity'
        )
    END;

END;


-- ------------------------------------------------------------
-- BILL ITEM DELETE VALIDATION
-- ------------------------------------------------------------

CREATE TRIGGER trg_supplier_bill_items_prevent_delete
BEFORE DELETE ON supplier_bill_items
WHEN NOT EXISTS (
    SELECT 1
    FROM supplier_bills AS bill
    WHERE bill.id = OLD.supplier_bill_id
      AND bill.status = 'draft'
)
BEGIN
    SELECT RAISE(ABORT, 'Only draft bill items can be deleted');
END;


-- ------------------------------------------------------------
-- APPROVAL VALIDATION
-- ------------------------------------------------------------

CREATE TRIGGER trg_supplier_bills_validate_approval
BEFORE UPDATE OF status ON supplier_bills
WHEN OLD.status = 'draft'
 AND NEW.status = 'approved'
BEGIN

    -- Approval metadata is mandatory.

    SELECT CASE
        WHEN NEW.approved_by IS NULL
          OR NEW.approved_at IS NULL
        THEN RAISE(ABORT, 'Supplier bill approval metadata is required')
    END;


    -- At least one bill item is required.

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM supplier_bill_items
            WHERE supplier_bill_id = NEW.id
        )
        THEN RAISE(ABORT, 'Supplier bill requires at least one item')
    END;


    -- Header totals must exactly match bill lines.

    SELECT CASE
        WHEN NEW.subtotal_paisa <> (
            SELECT COALESCE(
                SUM(quantity_billed * unit_cost_paisa),
                0
            )
            FROM supplier_bill_items
            WHERE supplier_bill_id = NEW.id
        )
        THEN RAISE(ABORT, 'Supplier bill subtotal does not match its items')
    END;

    SELECT CASE
        WHEN NEW.discount_paisa <> (
            SELECT COALESCE(SUM(discount_paisa), 0)
            FROM supplier_bill_items
            WHERE supplier_bill_id = NEW.id
        )
        THEN RAISE(ABORT, 'Supplier bill discount does not match its items')
    END;

    SELECT CASE
        WHEN NEW.tax_paisa <> (
            SELECT COALESCE(SUM(tax_paisa), 0)
            FROM supplier_bill_items
            WHERE supplier_bill_id = NEW.id
        )
        THEN RAISE(ABORT, 'Supplier bill tax does not match its items')
    END;


    -- Every receipt must already have its canonical
    -- completed-goods-receipt accounting source link.

    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM supplier_bill_items AS bill_item
            JOIN goods_receipt_items AS receipt_item
              ON receipt_item.id = bill_item.goods_receipt_item_id
            WHERE bill_item.supplier_bill_id = NEW.id
              AND NOT EXISTS (
                  SELECT 1
                  FROM accounting_source_links AS source_link
                  WHERE source_link.source_type = 'goods_receipt'
                    AND source_link.source_id = receipt_item.goods_receipt_id
                    AND source_link.event_type = 'goods_receipt_completed'
              )
        )
        THEN RAISE(
            ABORT,
            'Goods receipt must be accounted for before supplier bill approval'
        )
    END;


    -- Approved bills cannot collectively exceed accepted quantities.

    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM supplier_bill_items AS current_item
            JOIN goods_receipt_items AS receipt_item
              ON receipt_item.id = current_item.goods_receipt_item_id
            WHERE current_item.supplier_bill_id = NEW.id
              AND current_item.quantity_billed
                + COALESCE((
                    SELECT SUM(previous_item.quantity_billed)
                    FROM supplier_bill_items AS previous_item
                    JOIN supplier_bills AS previous_bill
                      ON previous_bill.id = previous_item.supplier_bill_id
                    WHERE previous_item.goods_receipt_item_id =
                          current_item.goods_receipt_item_id
                      AND previous_bill.status = 'approved'
                      AND previous_bill.id <> NEW.id
                ), 0)
                > receipt_item.quantity_accepted
        )
        THEN RAISE(
            ABORT,
            'Approved bills cannot exceed accepted receipt quantities'
        )
    END;


    -- A posted purchase journal with the exact bill reference
    -- must exist before approval.

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries AS journal
            WHERE journal.entry_source = 'purchase'
              AND journal.reference_type = 'supplier_bill'
              AND journal.reference_id = NEW.id
              AND journal.status = 'posted'
        )
        THEN RAISE(
            ABORT,
            'A matching posted supplier bill journal is required'
        )
    END;

END;


-- End of Section 2D supplier bill safeguards.

`;

if (!sql.trimEnd().endsWith('ON supplier_bill_items(goods_receipt_item_id);')) {
    throw new Error('Unexpected migration ending. No changes saved.');
}

sql = sql.trimEnd() + triggers;

fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: Supplier bill insert and currency safeguards added.');
console.log('PASS: Draft-only bill editing safeguards added.');
console.log('PASS: Bill item receipt, supplier and currency validation added.');
console.log('PASS: Bill item deletion safeguards added.');
console.log('PASS: Bill approval totals validation added.');
console.log('PASS: Accepted quantity and receipt accounting checks added.');
console.log('PASS: Exact posted journal reference validation added.');
console.log('SECTION 2D SAFEGUARDS APPENDED.');
