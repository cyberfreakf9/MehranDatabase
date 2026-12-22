const fs = require('fs');

const file = 'database/migrations/026_financial_accounting_foundation.sql';
let sql = fs.readFileSync(file, 'utf8');

const oldBlock = `              AND (
                    (NEW.source_type = 'invoice'
                        AND je.entry_source = 'sales')
                 OR (NEW.source_type = 'payment'
                        AND je.entry_source = 'payment')
                 OR (NEW.source_type = 'refund'
                        AND je.entry_source = 'refund')
                 OR (NEW.source_type = 'goods_receipt'
                        AND je.entry_source = 'purchase')
                 OR (NEW.source_type = 'supplier_bill'
                        AND je.entry_source = 'purchase')
              )`;

const newBlock = `              AND (
                    (NEW.source_type = 'invoice'
                        AND je.entry_source = 'sales'
                        AND je.reference_type = 'invoice'
                        AND je.reference_id = NEW.source_id)
                 OR (NEW.source_type = 'payment'
                        AND je.entry_source = 'payment'
                        AND je.reference_type = 'payment'
                        AND je.reference_id = NEW.source_id)
                 OR (NEW.source_type = 'refund'
                        AND je.entry_source = 'refund'
                        AND je.reference_type = 'refund'
                        AND je.reference_id = NEW.source_id)
                 OR (NEW.source_type = 'goods_receipt'
                        AND je.entry_source = 'purchase'
                        AND je.reference_type = 'goods_receipt'
                        AND je.reference_id = NEW.source_id)
                 OR (NEW.source_type = 'supplier_bill'
                        AND je.entry_source = 'purchase'
                        AND je.reference_type = 'supplier_bill'
                        AND je.reference_id = NEW.source_id)
              )`;

if (!sql.includes(oldBlock)) {
    throw new Error('Original journal validation block not found. No changes saved.');
}

const receiptBlock = `    -- Only completed goods receipts can be accounted for.

    SELECT CASE
        WHEN NEW.source_type = 'goods_receipt'
         AND NOT EXISTS (
            SELECT 1
            FROM goods_receipts gr
            WHERE gr.id = NEW.source_id
              AND gr.status = 'completed'
        )
        THEN RAISE(
            ABORT,
            'Only completed goods receipts can be linked to accounting'
        )
    END;

END;`;

const newReceiptBlock = `    -- Only completed goods receipts can be accounted for.

    SELECT CASE
        WHEN NEW.source_type = 'goods_receipt'
         AND NOT EXISTS (
            SELECT 1
            FROM goods_receipts gr
            WHERE gr.id = NEW.source_id
              AND gr.status = 'completed'
        )
        THEN RAISE(
            ABORT,
            'Only completed goods receipts can be linked to accounting'
        )
    END;


    -- Supplier bills must exist and be approved.

    SELECT CASE
        WHEN NEW.source_type = 'supplier_bill'
         AND NOT EXISTS (
            SELECT 1
            FROM supplier_bills sb
            WHERE sb.id = NEW.source_id
              AND sb.status = 'approved'
        )
        THEN RAISE(
            ABORT,
            'Only approved supplier bills can be linked to accounting'
        )
    END;

END;`;

if (!sql.includes(receiptBlock)) {
    throw new Error('Goods receipt validation block not found. No changes saved.');
}

sql = sql.replace(oldBlock, newBlock);
sql = sql.replace(receiptBlock, newReceiptBlock);

fs.writeFileSync(file, sql, 'utf8');

console.log('PASS: All five source types require matching journal references.');
console.log('PASS: Supplier bills must be approved before source linking.');
console.log('SECTION 2C SOURCE-LINK TRIGGER UPDATED.');
