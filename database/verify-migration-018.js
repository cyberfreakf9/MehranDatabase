
const Database = require("better-sqlite3");
const path = require("path");

const db = new Database(
    path.join(__dirname, "mehranautos.db"),
    { readonly: true }
);

let passed = 0;
let failed = 0;

function check(name, condition, details = "") {
    if (condition) {
        passed++;
        console.log(`PASS: ${name}`);
    } else {
        failed++;
        console.log(`FAIL: ${name}`);
        if (details) console.log(`      ${details}`);
    }
}

try {
    console.log("\n========================================");
    console.log("MIGRATION 018 DATABASE VERIFICATION");
    console.log("========================================\n");

    // --------------------------------------------------------
    // 1. TABLE EXISTENCE
    // --------------------------------------------------------

    console.log("========== TABLE EXISTENCE ==========\n");

    const expectedTables = [
        "invoices",
        "invoice_items",
        "invoice_credit_notes"
    ];

    for (const name of expectedTables) {
        const result = db.prepare(`
            SELECT name
            FROM sqlite_master
            WHERE type = 'table' AND name = ?
        `).get(name);

        check(`Table ${name} exists`, Boolean(result));
    }

    // --------------------------------------------------------
    // 2. INVOICES STRUCTURE
    // --------------------------------------------------------

    console.log("\n========== INVOICES STRUCTURE ==========\n");

    const invoiceColumns = db.prepare(
        "PRAGMA table_info(invoices)"
    ).all();

    console.table(invoiceColumns);

    const expectedInvoiceColumns = [
        "id",
        "order_id",
        "invoice_number",
        "invoice_status",
        "currency",
        "payment_status_at_issue",
        "customer_name",
        "customer_phone",
        "customer_email",
        "billing_address_json",
        "shipping_address_json",
        "store_name",
        "store_tagline",
        "store_address",
        "store_city",
        "store_country",
        "store_phone",
        "store_email",
        "tax_registration_number",
        "tax_enabled_at_issue",
        "tax_rate_at_issue",
        "tax_label_at_issue",
        "tax_included_in_prices_at_issue",
        "subtotal_paisa",
        "discount_paisa",
        "shipping_paisa",
        "tax_paisa",
        "total_paisa",
        "issued_at",
        "created_at"
    ];

    for (const column of expectedInvoiceColumns) {
        check(
            `Invoices column ${column} exists`,
            invoiceColumns.some(item => item.name === column)
        );
    }

    check(
        "Invoices has 30 expected columns",
        invoiceColumns.length === 30,
        `Found ${invoiceColumns.length} columns`
    );

    // --------------------------------------------------------
    // 3. INVOICE ITEMS STRUCTURE
    // --------------------------------------------------------

    console.log("\n========== INVOICE ITEMS STRUCTURE ==========\n");

    const itemColumns = db.prepare(
        "PRAGMA table_info(invoice_items)"
    ).all();

    console.table(itemColumns);

    const expectedItemColumns = [
        "id",
        "invoice_id",
        "order_id",
        "order_item_id",
        "product_name",
        "product_sku",
        "product_description",
        "variant_name",
        "quantity",
        "unit_price_paisa",
        "discount_paisa",
        "line_total_paisa",
        "created_at"
    ];

    for (const column of expectedItemColumns) {
        check(
            `Invoice items column ${column} exists`,
            itemColumns.some(item => item.name === column)
        );
    }

    check(
        "Invoice items has 13 expected columns",
        itemColumns.length === 13,
        `Found ${itemColumns.length} columns`
    );

    // --------------------------------------------------------
    // 4. CREDIT NOTES STRUCTURE
    // --------------------------------------------------------

    console.log("\n========== CREDIT NOTES STRUCTURE ==========\n");

    const creditColumns = db.prepare(
        "PRAGMA table_info(invoice_credit_notes)"
    ).all();

    console.table(creditColumns);

    const expectedCreditColumns = [
        "id",
        "invoice_id",
        "order_id",
        "payment_id",
        "refund_id",
        "credit_note_number",
        "credit_note_status",
        "currency",
        "amount_paisa",
        "reason",
        "issued_at",
        "created_at"
    ];

    for (const column of expectedCreditColumns) {
        check(
            `Credit notes column ${column} exists`,
            creditColumns.some(item => item.name === column)
        );
    }

    check(
        "Credit notes has 12 expected columns",
        creditColumns.length === 12,
        `Found ${creditColumns.length} columns`
    );

    // --------------------------------------------------------
    // 5. INDEX VERIFICATION
    // --------------------------------------------------------

    console.log("\n========== INDEX VERIFICATION ==========\n");

    const expectedIndexes = [
        "idx_invoices_order",
        "idx_invoices_status",
        "idx_invoices_issued_at",
        "idx_invoices_customer",
        "idx_invoice_items_invoice",
        "idx_invoice_items_order",
        "idx_invoice_items_order_item",
        "idx_invoice_credit_notes_invoice",
        "idx_invoice_credit_notes_order",
        "idx_invoice_credit_notes_payment"
    ];

    const actualIndexes = db.prepare(`
        SELECT name, tbl_name
        FROM sqlite_master
        WHERE type = 'index'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name
    `).all();

    console.table(
        actualIndexes.filter(index =>
            index.tbl_name.startsWith("invoice")
        )
    );

    for (const index of expectedIndexes) {
        check(
            `Index ${index} exists`,
            actualIndexes.some(item => item.name === index)
        );
    }

    // --------------------------------------------------------
    // 6. FOREIGN KEY VERIFICATION
    // --------------------------------------------------------

    console.log("\n========== FOREIGN KEY VERIFICATION ==========\n");

    const foreignKeyTables = [
        "invoices",
        "invoice_items",
        "invoice_credit_notes"
    ];

    for (const table of foreignKeyTables) {
        const foreignKeys = db.prepare(
            `PRAGMA foreign_key_list(${table})`
        ).all();

        console.log(`\n${table.toUpperCase()} FOREIGN KEYS:`);
        console.table(foreignKeys);

        check(
            `${table} has foreign keys`,
            foreignKeys.length > 0
        );
    }

    // --------------------------------------------------------
    // 7. UNIQUE CONSTRAINT VERIFICATION
    // --------------------------------------------------------

    console.log("\n========== UNIQUE CONSTRAINTS ==========\n");

    const uniqueChecks = [
        {
            table: "invoices",
            column: "order_id",
            label: "One invoice per order"
        },
        {
            table: "invoices",
            column: "invoice_number",
            label: "Unique invoice number"
        },
        {
            table: "invoice_items",
            column: "invoice_id",
            label: "Invoice item composite uniqueness"
        },
        {
            table: "invoice_credit_notes",
            column: "refund_id",
            label: "One credit note per refund"
        },
        {
            table: "invoice_credit_notes",
            column: "credit_note_number",
            label: "Unique credit note number"
        }
    ];

    for (const item of uniqueChecks) {
        const indexes = db.prepare(
            `PRAGMA index_list(${item.table})`
        ).all();

        const hasUniqueIndex = indexes.some(index => {
            if (index.unique !== 1) return false;

            const columns = db.prepare(
                `PRAGMA index_info(${index.name})`
            ).all().map(column => column.name);

            if (item.table === "invoice_items") {
                return (
                    columns.length === 2 &&
                    columns.includes("invoice_id") &&
                    columns.includes("order_item_id")
                );
            }

            return (
                columns.length === 1 &&
                columns[0] === item.column
            );
        });

        check(item.label, hasUniqueIndex);
    }

    // --------------------------------------------------------
    // 8. MIGRATION HISTORY
    // --------------------------------------------------------

    console.log("\n========== MIGRATION HISTORY ==========\n");

    const migration = db.prepare(`
        SELECT version, applied_at
        FROM schema_migrations
        WHERE version = ?
    `).get("018_invoice_management");

    console.log(migration);

    check(
        "Migration 018 recorded in schema_migrations",
        Boolean(migration)
    );

    // --------------------------------------------------------
    // 9. DATABASE INTEGRITY
    // --------------------------------------------------------

    console.log("\n========== DATABASE INTEGRITY ==========\n");

    const foreignKeyViolations = db.pragma("foreign_key_check");

    check(
        "Foreign key integrity is clean",
        foreignKeyViolations.length === 0,
        JSON.stringify(foreignKeyViolations)
    );

    const integrity = db.pragma("integrity_check");

    check(
        "SQLite integrity check is OK",
        integrity.length === 1 && integrity[0].integrity_check === "ok",
        JSON.stringify(integrity)
    );

    // --------------------------------------------------------
    // 10. TOTAL TABLE COUNT
    // --------------------------------------------------------

    console.log("\n========== DATABASE SUMMARY ==========\n");

    const tableCount = db.prepare(`
        SELECT COUNT(*) AS total
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
    `).get();

    console.log("TOTAL DATABASE TABLES:", tableCount.total);

    check(
        "Database contains 64 tables",
        tableCount.total === 64,
        `Found ${tableCount.total} tables`
    );

    // --------------------------------------------------------
    // FINAL RESULT
    // --------------------------------------------------------

    console.log("\n========================================");
    console.log("MIGRATION 018 VERIFICATION RESULTS");
    console.log("========================================");
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log("========================================");

    if (failed === 0) {
        console.log("\nMIGRATION 018 VERIFICATION: SUCCESS");
    } else {
        console.log("\nMIGRATION 018 VERIFICATION: FAILED");
        process.exitCode = 1;
    }

} catch (error) {
    console.error("\nVERIFICATION ERROR:");
    console.error(error);
    process.exitCode = 1;

} finally {
    db.close();
}
