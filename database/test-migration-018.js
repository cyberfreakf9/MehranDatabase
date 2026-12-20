
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const db = new Database(":memory:");

let passed = 0;
let failed = 0;

function pass(name) {
    passed++;
    console.log(`PASS: ${name}`);
}

function fail(name, error) {
    failed++;
    console.log(`FAIL: ${name}`);
    if (error) console.log(`      ${error.message}`);
}

function test(name, callback) {
    try {
        callback();
        pass(name);
    } catch (error) {
        fail(name, error);
    }
}

function expectError(name, callback) {
    try {
        callback();
        fail(name, new Error("Expected database operation to fail."));
    } catch (error) {
        if (error.message === "Expected database operation to fail.") {
            fail(name, error);
        } else {
            pass(name);
        }
    }
}

try {
    db.pragma("foreign_keys = ON");

    // --------------------------------------------------------
    // Parent tables with the same composite unique keys
    // required by Migration 018.
    // --------------------------------------------------------

    db.exec(`
        CREATE TABLE orders (
            id INTEGER PRIMARY KEY
        );

        CREATE TABLE order_items (
            id INTEGER PRIMARY KEY,
            order_id INTEGER NOT NULL,
            UNIQUE (id, order_id),
            FOREIGN KEY (order_id) REFERENCES orders(id)
        );

        CREATE TABLE payments (
            id INTEGER PRIMARY KEY,
            order_id INTEGER NOT NULL,
            UNIQUE (id, order_id),
            FOREIGN KEY (order_id) REFERENCES orders(id)
        );

        CREATE TABLE refunds (
            id INTEGER PRIMARY KEY,
            payment_id INTEGER NOT NULL,
            UNIQUE (id, payment_id),
            FOREIGN KEY (payment_id) REFERENCES payments(id)
        );

        INSERT INTO orders (id) VALUES (1), (2);

        INSERT INTO order_items (id, order_id)
        VALUES (1, 1), (2, 2);

        INSERT INTO payments (id, order_id)
        VALUES (1, 1), (2, 2);

        INSERT INTO refunds (id, payment_id)
        VALUES (1, 1), (2, 1), (3, 2);
    `);

    // --------------------------------------------------------
    // Load migration SQL.
    // --------------------------------------------------------

    const migrationPath = path.join(
        __dirname,
        "migrations",
        "018_invoice_management.sql"
    );

    const migrationSQL = fs.readFileSync(migrationPath, "utf8");

    db.exec(migrationSQL);

    console.log("\nMIGRATION SQL: SUCCESS\n");

    // --------------------------------------------------------
    // Table existence.
    // --------------------------------------------------------

    const expectedTables = [
        "invoices",
        "invoice_items",
        "invoice_credit_notes"
    ];

    for (const table of expectedTables) {
        test(`Table ${table} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'table' AND name = ?
            `).get(table);

            if (!result) throw new Error("Table not found.");
        });
    }

    // --------------------------------------------------------
    // Invoice helper.
    // --------------------------------------------------------

    function insertInvoice(overrides = {}) {
        const values = {
            order_id: 1,
            invoice_number: "INV-MA-2026-000001",
            invoice_status: "issued",
            currency: "PKR",
            payment_status_at_issue: "unpaid",

            customer_name: "Test Customer",
            customer_phone: "03001234567",
            customer_email: "customer@example.com",

            billing_address_json: null,

            shipping_address_json: JSON.stringify({
                address_line_1: "Test Street",
                city: "Karachi",
                country: "Pakistan"
            }),

            store_name: "Mehran Autos",
            store_tagline: "Quality Auto Spare Parts",
            store_address: "FB Area, Block 16",
            store_city: "Karachi",
            store_country: "Pakistan",

            store_phone: null,
            store_email: null,
            tax_registration_number: null,

            tax_enabled_at_issue: 0,
            tax_rate_at_issue: 0,
            tax_label_at_issue: "Tax",
            tax_included_in_prices_at_issue: 0,

            subtotal_paisa: 100000,
            discount_paisa: 5000,
            shipping_paisa: 10000,
            tax_paisa: 0,
            total_paisa: 105000,

            ...overrides
        };

        const columns = Object.keys(values);
        const placeholders = columns.map(() => "?").join(", ");

        const result = db.prepare(`
            INSERT INTO invoices (${columns.join(", ")})
            VALUES (${placeholders})
        `).run(...Object.values(values));

        return result.lastInsertRowid;
    }

    // --------------------------------------------------------
    // Invoice item helper.
    // --------------------------------------------------------

    function insertInvoiceItem(invoiceId, orderId, orderItemId, overrides = {}) {
        const values = {
            invoice_id: invoiceId,
            order_id: orderId,
            order_item_id: orderItemId,

            product_name: "Test Brake Pad",
            product_sku: "BP-001",
            product_description: "Test product description",
            variant_name: null,

            quantity: 2,
            unit_price_paisa: 50000,
            discount_paisa: 5000,
            line_total_paisa: 95000,

            ...overrides
        };

        const columns = Object.keys(values);
        const placeholders = columns.map(() => "?").join(", ");

        return db.prepare(`
            INSERT INTO invoice_items (${columns.join(", ")})
            VALUES (${placeholders})
        `).run(...Object.values(values));
    }

    // --------------------------------------------------------
    // Credit note helper.
    // --------------------------------------------------------

    function insertCreditNote(
        invoiceId,
        orderId,
        paymentId,
        refundId,
        overrides = {}
    ) {
        const values = {
            invoice_id: invoiceId,
            order_id: orderId,
            payment_id: paymentId,
            refund_id: refundId,

            credit_note_number: `CN-MA-${refundId}`,
            credit_note_status: "issued",
            currency: "PKR",
            amount_paisa: 25000,
            reason: "Customer refund",

            ...overrides
        };

        const columns = Object.keys(values);
        const placeholders = columns.map(() => "?").join(", ");

        return db.prepare(`
            INSERT INTO invoice_credit_notes (${columns.join(", ")})
            VALUES (${placeholders})
        `).run(...Object.values(values));
    }

    // --------------------------------------------------------
    // Invoice tests.
    // --------------------------------------------------------

    console.log("\n========== INVOICE TESTS ==========\n");

    const invoiceId = insertInvoice();

    test("Valid COD invoice accepted as unpaid", () => {
        const invoice = db.prepare(`
            SELECT payment_status_at_issue
            FROM invoices
            WHERE id = ?
        `).get(invoiceId);

        if (invoice.payment_status_at_issue !== "unpaid") {
            throw new Error("COD invoice should be unpaid.");
        }
    });

    test("Valid paid invoice accepted", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-2026-000002",
            payment_status_at_issue: "paid"
        });
    });

    test("Optional billing address accepted", () => {
        const invoice = db.prepare(`
            SELECT billing_address_json
            FROM invoices
            WHERE id = ?
        `).get(invoiceId);

        if (invoice.billing_address_json !== null) {
            throw new Error("Expected NULL billing address.");
        }
    });

    test("Optional store contact details accepted", () => {
        const invoice = db.prepare(`
            SELECT store_phone, store_email, tax_registration_number
            FROM invoices
            WHERE id = ?
        `).get(invoiceId);

        if (
            invoice.store_phone !== null ||
            invoice.store_email !== null ||
            invoice.tax_registration_number !== null
        ) {
            throw new Error("Expected optional details to be NULL.");
        }
    });

    test("Tax settings snapshot accepted", () => {
        const invoice = db.prepare(`
            SELECT tax_enabled_at_issue, tax_rate_at_issue
            FROM invoices
            WHERE id = ?
        `).get(invoiceId);

        if (
            invoice.tax_enabled_at_issue !== 0 ||
            invoice.tax_rate_at_issue !== 0
        ) {
            throw new Error("Unexpected tax settings.");
        }
    });

    expectError("Duplicate invoice for same order rejected", () => {
        insertInvoice({
            invoice_number: "INV-MA-DUPLICATE"
        });
    });

    expectError("Duplicate invoice number rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-2026-000001"
        });
    });

    expectError("Nonexistent order rejected", () => {
        insertInvoice({
            order_id: 999,
            invoice_number: "INV-MA-999999"
        });
    });

    expectError("Invalid invoice status rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-INVALID-STATUS",
            invoice_status: "pending"
        });
    });

    expectError("Invalid payment status rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-INVALID-PAYMENT",
            payment_status_at_issue: "unknown"
        });
    });

    expectError("Invalid shipping JSON rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-INVALID-JSON",
            shipping_address_json: "{invalid json}"
        });
    });

    expectError("Invalid billing JSON rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-INVALID-BILLING",
            billing_address_json: "{invalid json}"
        });
    });

    expectError("Negative invoice subtotal rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-NEGATIVE",
            subtotal_paisa: -100
        });
    });

    expectError("Discount greater than subtotal rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-INVALID-DISCOUNT",
            discount_paisa: 200000
        });
    });

    expectError("Incorrect invoice total rejected", () => {
        insertInvoice({
            order_id: 2,
            invoice_number: "INV-MA-INVALID-TOTAL",
            total_paisa: 999
        });
    });

    // --------------------------------------------------------
    // Invoice item tests.
    // --------------------------------------------------------

    console.log("\n========== INVOICE ITEM TESTS ==========\n");

    test("Valid invoice item accepted", () => {
        insertInvoiceItem(invoiceId, 1, 1);
    });

    expectError("Duplicate order item on same invoice rejected", () => {
        insertInvoiceItem(invoiceId, 1, 1);
    });

    expectError("Nonexistent invoice rejected", () => {
        insertInvoiceItem(999, 1, 2);
    });

    expectError("Nonexistent order item rejected", () => {
        insertInvoiceItem(invoiceId, 1, 999);
    });

    expectError("Invoice item from another order rejected", () => {
        insertInvoiceItem(invoiceId, 1, 2);
    });

    expectError("Invoice and order mismatch rejected", () => {
        insertInvoiceItem(invoiceId, 2, 2);
    });

    expectError("Zero quantity rejected", () => {
        insertInvoiceItem(invoiceId, 1, 1, {
            quantity: 0
        });
    });

    expectError("Negative quantity rejected", () => {
        insertInvoiceItem(invoiceId, 1, 1, {
            quantity: -1
        });
    });

    expectError("Negative unit price rejected", () => {
        insertInvoiceItem(invoiceId, 1, 1, {
            unit_price_paisa: -100
        });
    });

    expectError("Negative item discount rejected", () => {
        insertInvoiceItem(invoiceId, 1, 1, {
            discount_paisa: -100
        });
    });

    expectError("Discount greater than line value rejected", () => {
        insertInvoiceItem(invoiceId, 1, 1, {
            discount_paisa: 200000
        });
    });

    expectError("Incorrect line total rejected", () => {
        insertInvoiceItem(invoiceId, 1, 1, {
            line_total_paisa: 100
        });
    });

    // --------------------------------------------------------
    // Credit note tests.
    // --------------------------------------------------------

    console.log("\n========== CREDIT NOTE TESTS ==========\n");

    test("Valid credit note accepted", () => {
        insertCreditNote(invoiceId, 1, 1, 1);
    });

    test("Multiple credit notes for one invoice accepted", () => {
        insertCreditNote(invoiceId, 1, 1, 2, {
            credit_note_number: "CN-MA-2"
        });
    });

    expectError("Duplicate refund credit note rejected", () => {
        insertCreditNote(invoiceId, 1, 1, 1, {
            credit_note_number: "CN-MA-DUPLICATE"
        });
    });

    expectError("Duplicate credit note number rejected", () => {
        insertCreditNote(invoiceId, 1, 1, 2, {
            credit_note_number: "CN-MA-1"
        });
    });

    expectError("Nonexistent invoice for credit note rejected", () => {
        insertCreditNote(999, 1, 1, 3, {
            credit_note_number: "CN-MA-INVALID-INVOICE"
        });
    });

    expectError("Nonexistent refund rejected", () => {
        insertCreditNote(invoiceId, 1, 1, 999, {
            credit_note_number: "CN-MA-INVALID-REFUND"
        });
    });

    expectError("Credit note with wrong payment rejected", () => {
        insertCreditNote(invoiceId, 1, 2, 3, {
            credit_note_number: "CN-MA-WRONG-PAYMENT"
        });
    });

    expectError("Credit note with wrong order rejected", () => {
        insertCreditNote(invoiceId, 2, 2, 3, {
            credit_note_number: "CN-MA-WRONG-ORDER"
        });
    });

    expectError("Zero credit note amount rejected", () => {
        insertCreditNote(invoiceId, 1, 1, 3, {
            credit_note_number: "CN-MA-ZERO",
            amount_paisa: 0
        });
    });

    expectError("Negative credit note amount rejected", () => {
        insertCreditNote(invoiceId, 1, 1, 3, {
            credit_note_number: "CN-MA-NEGATIVE",
            amount_paisa: -100
        });
    });

    expectError("Invalid credit note status rejected", () => {
        insertCreditNote(invoiceId, 1, 1, 3, {
            credit_note_number: "CN-MA-INVALID-STATUS",
            credit_note_status: "pending"
        });
    });

    expectError("Empty credit note reason rejected", () => {
        insertCreditNote(invoiceId, 1, 1, 3, {
            credit_note_number: "CN-MA-EMPTY-REASON",
            reason: ""
        });
    });

    // --------------------------------------------------------
    // Index tests: names taken from the current migration SQL.
    // --------------------------------------------------------

    console.log("\n========== INDEX TESTS ==========\n");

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

    for (const indexName of expectedIndexes) {
        test(`Index ${indexName} exists`, () => {
            const result = db.prepare(`
                SELECT name
                FROM sqlite_master
                WHERE type = 'index' AND name = ?
            `).get(indexName);

            if (!result) throw new Error("Index not found.");
        });
    }

    // --------------------------------------------------------
    // Foreign-key integrity.
    // --------------------------------------------------------

    console.log("\n========== FOREIGN KEY TESTS ==========\n");

    test("Foreign key check is clean", () => {
        const violations = db.pragma("foreign_key_check");

        if (violations.length > 0) {
            throw new Error(JSON.stringify(violations));
        }
    });

    // --------------------------------------------------------
    // Final result.
    // --------------------------------------------------------

    console.log("\n====================================");
    console.log("MIGRATION 018 TEST RESULTS");
    console.log("====================================");
    console.log(`PASSED: ${passed}`);
    console.log(`FAILED: ${failed}`);
    console.log("====================================");

    if (failed > 0) {
        process.exitCode = 1;
        console.log("\nMIGRATION 018 TESTING: FAILED");
    } else {
        console.log("\nMIGRATION 018 TESTING: SUCCESS");
    }

} catch (error) {
    console.error("\nMIGRATION 018 SQL: FAILED");
    console.error(error);
    process.exitCode = 1;

} finally {
    db.close();
}
