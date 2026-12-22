-- ============================================================
-- MIGRATION 026
-- FINANCIAL ACCOUNTING FOUNDATION
-- ============================================================
--
-- SECTION 1: CORE DOUBLE-ENTRY ACCOUNTING
--
-- Creates:
--   1. accounting_periods
--   2. chart_of_accounts
--   3. journal_entries
--   4. journal_entry_lines
--
-- Monetary values are stored as integer paisa.
-- Draft journals do not affect financial reports.
-- Posted journals are immutable.
-- Posted journals must balance.
-- ============================================================


-- ============================================================
-- 1. ACCOUNTING PERIODS
-- ============================================================

CREATE TABLE accounting_periods (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    period_code TEXT NOT NULL UNIQUE,
    period_name TEXT NOT NULL,

    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'open'
        CHECK (
            status IN ('open', 'closed', 'locked')
        ),

    notes TEXT,

    created_by INTEGER,
    closed_by INTEGER,

    closed_at TEXT,
    locked_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (length(trim(period_code)) > 0),
    CHECK (length(trim(period_name)) > 0),

    CHECK (
        date(start_date) IS NOT NULL
        AND date(start_date) = start_date
    ),

    CHECK (
        date(end_date) IS NOT NULL
        AND date(end_date) = end_date
    ),

    CHECK (end_date >= start_date),

    CHECK (
        (status = 'open' AND closed_at IS NULL AND locked_at IS NULL)
        OR
        (status = 'closed' AND closed_at IS NOT NULL AND locked_at IS NULL)
        OR
        (status = 'locked' AND closed_at IS NOT NULL AND locked_at IS NOT NULL)
    ),

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (closed_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_accounting_periods_dates
ON accounting_periods(start_date, end_date);

CREATE INDEX idx_accounting_periods_status
ON accounting_periods(status);


-- Prevent overlapping accounting periods.

CREATE TRIGGER trg_accounting_periods_no_overlap_insert
BEFORE INSERT ON accounting_periods
BEGIN
    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM accounting_periods ap
            WHERE NEW.start_date <= ap.end_date
              AND NEW.end_date >= ap.start_date
        )
        THEN RAISE(
            ABORT,
            'Accounting periods cannot overlap'
        )
    END;
END;


CREATE TRIGGER trg_accounting_periods_no_overlap_update
BEFORE UPDATE OF start_date, end_date ON accounting_periods
BEGIN
    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM accounting_periods ap
            WHERE ap.id != OLD.id
              AND NEW.start_date <= ap.end_date
              AND NEW.end_date >= ap.start_date
        )
        THEN RAISE(
            ABORT,
            'Accounting periods cannot overlap'
        )
    END;
END;


-- Accounting periods with posted entries cannot be removed
-- or have their date boundaries changed.

CREATE TRIGGER trg_accounting_periods_protect_posted_entries
BEFORE UPDATE OF start_date, end_date ON accounting_periods
WHEN EXISTS (
    SELECT 1
    FROM journal_entries je
    WHERE je.period_id = OLD.id
      AND je.status = 'posted'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Accounting period dates cannot change after journals are posted'
    );
END;


CREATE TRIGGER trg_accounting_periods_protect_delete
BEFORE DELETE ON accounting_periods
WHEN EXISTS (
    SELECT 1
    FROM journal_entries je
    WHERE je.period_id = OLD.id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Accounting periods with journal history cannot be deleted'
    );
END;


-- ============================================================
-- 2. CHART OF ACCOUNTS
-- ============================================================

CREATE TABLE chart_of_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    account_code TEXT NOT NULL UNIQUE,
    account_name TEXT NOT NULL,

    account_type TEXT NOT NULL
        CHECK (
            account_type IN (
                'asset',
                'liability',
                'equity',
                'income',
                'expense'
            )
        ),

    normal_balance TEXT NOT NULL
        CHECK (
            normal_balance IN ('debit', 'credit')
        ),

    parent_account_id INTEGER,

    description TEXT,

    is_control_account INTEGER NOT NULL DEFAULT 0
        CHECK (is_control_account IN (0, 1)),

    control_type TEXT
        CHECK (
            control_type IS NULL
            OR control_type IN (
                'accounts_receivable',
                'accounts_payable',
                'goods_received_not_invoiced',
                'inventory',
                'tax_payable',
                'tax_receivable',
                'cash',
                'bank',
                'other'
            )
        ),

    allow_manual_posting INTEGER NOT NULL DEFAULT 1
        CHECK (allow_manual_posting IN (0, 1)),

    status TEXT NOT NULL DEFAULT 'active'
        CHECK (
            status IN ('active', 'inactive', 'archived')
        ),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (length(trim(account_code)) > 0),
    CHECK (length(trim(account_name)) > 0),

    CHECK (
        (is_control_account = 0 AND control_type IS NULL)
        OR
        (is_control_account = 1 AND control_type IS NOT NULL)
    ),

    CHECK (
        parent_account_id IS NULL
        OR parent_account_id != id
    ),

    FOREIGN KEY (parent_account_id)
        REFERENCES chart_of_accounts(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_chart_of_accounts_type
ON chart_of_accounts(account_type);

CREATE INDEX idx_chart_of_accounts_parent
ON chart_of_accounts(parent_account_id);

CREATE INDEX idx_chart_of_accounts_status
ON chart_of_accounts(status);

CREATE INDEX idx_chart_of_accounts_control
ON chart_of_accounts(control_type);


-- An account cannot be its own parent.

CREATE TRIGGER trg_chart_of_accounts_no_self_parent
BEFORE UPDATE OF parent_account_id ON chart_of_accounts
WHEN NEW.parent_account_id = OLD.id
BEGIN
    SELECT RAISE(
        ABORT,
        'An account cannot be its own parent'
    );
END;


-- Accounts with posted journal history cannot be deleted.

CREATE TRIGGER trg_chart_of_accounts_protect_delete
BEFORE DELETE ON chart_of_accounts
WHEN EXISTS (
    SELECT 1
    FROM journal_entry_lines jel
    INNER JOIN journal_entries je
        ON je.id = jel.journal_entry_id
    WHERE jel.account_id = OLD.id
      AND je.status = 'posted'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Accounts with posted journal history cannot be deleted'
    );
END;


-- ============================================================
-- 3. JOURNAL ENTRIES
-- ============================================================

CREATE TABLE journal_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    journal_number TEXT NOT NULL UNIQUE,

    period_id INTEGER NOT NULL,

    entry_date TEXT NOT NULL,

    description TEXT NOT NULL,

    reference_type TEXT,
    reference_id INTEGER,

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (
            status IN ('draft', 'posted', 'void')
        ),

    reversal_of_entry_id INTEGER UNIQUE,

    created_by INTEGER NOT NULL,
    posted_by INTEGER,

    posted_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (length(trim(journal_number)) > 0),
    CHECK (length(trim(description)) > 0),

    CHECK (
        date(entry_date) IS NOT NULL
        AND date(entry_date) = entry_date
    ),

    CHECK (
        (status = 'posted' AND posted_by IS NOT NULL AND posted_at IS NOT NULL)
        OR
        (status != 'posted' AND posted_by IS NULL AND posted_at IS NULL)
    ),

    CHECK (
        (reference_type IS NULL AND reference_id IS NULL)
        OR
        (
            reference_type IS NOT NULL
            AND length(trim(reference_type)) > 0
            AND reference_id IS NOT NULL
            AND reference_id > 0
        )
    ),

    CHECK (
        reversal_of_entry_id IS NULL
        OR reversal_of_entry_id != id
    ),

    FOREIGN KEY (period_id)
        REFERENCES accounting_periods(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (reversal_of_entry_id)
        REFERENCES journal_entries(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (posted_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_journal_entries_period
ON journal_entries(period_id);

CREATE INDEX idx_journal_entries_date
ON journal_entries(entry_date);

CREATE INDEX idx_journal_entries_status
ON journal_entries(status);

CREATE INDEX idx_journal_entries_reference
ON journal_entries(reference_type, reference_id);

CREATE INDEX idx_journal_entries_created_by
ON journal_entries(created_by);


-- Journal date must fall within its accounting period.
-- The period must be open for new or modified draft entries.

CREATE TRIGGER trg_journal_entries_validate_period_insert
BEFORE INSERT ON journal_entries
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM accounting_periods ap
            WHERE ap.id = NEW.period_id
              AND NEW.entry_date BETWEEN ap.start_date AND ap.end_date
              AND ap.status = 'open'
        )
        THEN RAISE(
            ABORT,
            'Journal date must fall within an open accounting period'
        )
    END;
END;


CREATE TRIGGER trg_journal_entries_validate_period_update
BEFORE UPDATE OF period_id, entry_date ON journal_entries
WHEN OLD.status = 'draft'
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM accounting_periods ap
            WHERE ap.id = NEW.period_id
              AND NEW.entry_date BETWEEN ap.start_date AND ap.end_date
              AND ap.status = 'open'
        )
        THEN RAISE(
            ABORT,
            'Journal date must fall within an open accounting period'
        )
    END;
END;


-- A journal can only be posted while its period is open.

CREATE TRIGGER trg_journal_entries_validate_posting_period
BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status = 'posted'
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM accounting_periods ap
            WHERE ap.id = NEW.period_id
              AND NEW.entry_date BETWEEN ap.start_date AND ap.end_date
              AND ap.status = 'open'
        )
        THEN RAISE(
            ABORT,
            'Journal cannot be posted into a closed or locked period'
        )
    END;
END;


-- A journal must contain at least two lines and balance
-- before it can be posted.

CREATE TRIGGER trg_journal_entries_validate_balance
BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status = 'posted'
BEGIN
    SELECT CASE
        WHEN (
            SELECT COUNT(*)
            FROM journal_entry_lines jel
            WHERE jel.journal_entry_id = OLD.id
        ) < 2
        THEN RAISE(
            ABORT,
            'A posted journal must contain at least two lines'
        )
    END;

    SELECT CASE
        WHEN (
            SELECT COALESCE(SUM(debit_paisa), 0)
            FROM journal_entry_lines
            WHERE journal_entry_id = OLD.id
        ) <= 0
        THEN RAISE(
            ABORT,
            'A posted journal must contain debit entries'
        )
    END;

    SELECT CASE
        WHEN (
            SELECT COALESCE(SUM(debit_paisa), 0)
            FROM journal_entry_lines
            WHERE journal_entry_id = OLD.id
        ) != (
            SELECT COALESCE(SUM(credit_paisa), 0)
            FROM journal_entry_lines
            WHERE journal_entry_id = OLD.id
        )
        THEN RAISE(
            ABORT,
            'Journal debits must equal journal credits'
        )
    END;
END;


-- Posted journals cannot be edited or deleted.
-- Corrections must use a separate reversal journal.

CREATE TRIGGER trg_journal_entries_posted_immutable_update
BEFORE UPDATE ON journal_entries
WHEN OLD.status = 'posted'
BEGIN
    SELECT RAISE(
        ABORT,
        'Posted journal entries are immutable'
    );
END;


CREATE TRIGGER trg_journal_entries_posted_immutable_delete
BEFORE DELETE ON journal_entries
WHEN OLD.status = 'posted'
BEGIN
    SELECT RAISE(
        ABORT,
        'Posted journal entries cannot be deleted'
    );
END;


-- ============================================================
-- 4. JOURNAL ENTRY LINES
-- ============================================================

CREATE TABLE journal_entry_lines (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    journal_entry_id INTEGER NOT NULL,

    line_number INTEGER NOT NULL,

    account_id INTEGER NOT NULL,

    description TEXT,

    debit_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (debit_paisa >= 0),

    credit_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (credit_paisa >= 0),

    customer_id INTEGER,
    supplier_id INTEGER,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (line_number > 0),

    CHECK (
        (debit_paisa > 0 AND credit_paisa = 0)
        OR
        (credit_paisa > 0 AND debit_paisa = 0)
    ),

    CHECK (
        customer_id IS NULL
        OR supplier_id IS NULL
    ),

    FOREIGN KEY (journal_entry_id)
        REFERENCES journal_entries(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (account_id)
        REFERENCES chart_of_accounts(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (customer_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT,

    UNIQUE (journal_entry_id, line_number)
);


CREATE INDEX idx_journal_entry_lines_journal
ON journal_entry_lines(journal_entry_id);

CREATE INDEX idx_journal_entry_lines_account
ON journal_entry_lines(account_id);

CREATE INDEX idx_journal_entry_lines_customer
ON journal_entry_lines(customer_id);

CREATE INDEX idx_journal_entry_lines_supplier
ON journal_entry_lines(supplier_id);


-- Journal lines can only be added to draft journals.
-- The account must be active and allow manual posting.

CREATE TRIGGER trg_journal_entry_lines_validate_insert
BEFORE INSERT ON journal_entry_lines
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = NEW.journal_entry_id
              AND je.status = 'draft'
        )
        THEN RAISE(
            ABORT,
            'Journal lines can only be added to draft journals'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM chart_of_accounts coa
            WHERE coa.id = NEW.account_id
              AND coa.status = 'active'
              AND coa.allow_manual_posting = 1
        )
        THEN RAISE(
            ABORT,
            'Journal line requires an active account that allows manual posting'
        )
    END;
END;


CREATE TRIGGER trg_journal_entry_lines_validate_update
BEFORE UPDATE ON journal_entry_lines
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = OLD.journal_entry_id
              AND je.status = 'draft'
        )
        OR NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = NEW.journal_entry_id
              AND je.status = 'draft'
        )
        THEN RAISE(
            ABORT,
            'Journal lines can only be changed while their journals are drafts'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM chart_of_accounts coa
            WHERE coa.id = NEW.account_id
              AND coa.status = 'active'
              AND coa.allow_manual_posting = 1
        )
        THEN RAISE(
            ABORT,
            'Journal line requires an active account that allows manual posting'
        )
    END;
END;


CREATE TRIGGER trg_journal_entry_lines_validate_delete
BEFORE DELETE ON journal_entry_lines
WHEN NOT EXISTS (
    SELECT 1
    FROM journal_entries je
    WHERE je.id = OLD.journal_entry_id
      AND je.status = 'draft'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Journal lines can only be deleted while their journals are drafts'
    );
END;


-- ============================================================
-- END OF SECTION 1
-- ============================================================

-- ============================================================
-- SECTION 1A: JOURNAL POSTING SAFEGUARDS
-- ============================================================

-- Every journal must begin as a draft.
-- Direct insertion as posted or void is prohibited.

CREATE TRIGGER trg_journal_entries_insert_draft_only
BEFORE INSERT ON journal_entries
WHEN NEW.status <> 'draft'
BEGIN
    SELECT RAISE(
        ABORT,
        'New journal entries must begin as drafts'
    );
END;


-- Identify the origin of each journal.
-- This allows application-generated accounting entries
-- to use designated control accounts.

ALTER TABLE journal_entries
ADD COLUMN entry_source TEXT NOT NULL DEFAULT 'manual'
CHECK (
    entry_source IN (
        'manual',
        'sales',
        'payment',
        'refund',
        'purchase',
        'expense',
        'transfer',
        'adjustment',
        'opening_balance',
        'reversal',
        'tax'
    )
);


-- Journal source cannot be changed after creation.

CREATE TRIGGER trg_journal_entries_source_immutable
BEFORE UPDATE OF entry_source ON journal_entries
BEGIN
    SELECT RAISE(
        ABORT,
        'Journal entry source cannot be changed'
    );
END;


-- Only draft journals may transition to posted or void.
-- Posted and void journals cannot change status.

CREATE TRIGGER trg_journal_entries_validate_status_transition
BEFORE UPDATE OF status ON journal_entries
WHEN (
    OLD.status <> 'draft'
    OR NEW.status NOT IN ('posted', 'void')
)
AND NEW.status <> OLD.status
BEGIN
    SELECT RAISE(
        ABORT,
        'Invalid journal status transition'
    );
END;


CREATE TRIGGER trg_journal_entries_void_immutable
BEFORE UPDATE ON journal_entries
WHEN OLD.status = 'void'
BEGIN
    SELECT RAISE(
        ABORT,
        'Void journal entries cannot be changed'
    );
END;


CREATE TRIGGER trg_journal_entries_void_no_delete
BEFORE DELETE ON journal_entries
WHEN OLD.status = 'void'
BEGIN
    SELECT RAISE(
        ABORT,
        'Void journal entries cannot be deleted'
    );
END;


-- Manual journals cannot post to accounts that prohibit
-- manual posting. System-generated journals may use them.

DROP TRIGGER trg_journal_entry_lines_validate_insert;

CREATE TRIGGER trg_journal_entry_lines_validate_insert
BEFORE INSERT ON journal_entry_lines
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = NEW.journal_entry_id
              AND je.status = 'draft'
        )
        THEN RAISE(
            ABORT,
            'Journal lines can only be added to draft journals'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM chart_of_accounts coa
            WHERE coa.id = NEW.account_id
              AND coa.status = 'active'
        )
        THEN RAISE(
            ABORT,
            'Journal line requires an active account'
        )
    END;

    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM journal_entries je
            INNER JOIN chart_of_accounts coa
                ON coa.id = NEW.account_id
            WHERE je.id = NEW.journal_entry_id
              AND je.entry_source = 'manual'
              AND coa.allow_manual_posting = 0
        )
        THEN RAISE(
            ABORT,
            'Manual journals cannot use this account'
        )
    END;
END;


DROP TRIGGER trg_journal_entry_lines_validate_update;

CREATE TRIGGER trg_journal_entry_lines_validate_update
BEFORE UPDATE ON journal_entry_lines
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = OLD.journal_entry_id
              AND je.status = 'draft'
        )
        OR NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = NEW.journal_entry_id
              AND je.status = 'draft'
        )
        THEN RAISE(
            ABORT,
            'Journal lines can only be changed while their journals are drafts'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM chart_of_accounts coa
            WHERE coa.id = NEW.account_id
              AND coa.status = 'active'
        )
        THEN RAISE(
            ABORT,
            'Journal line requires an active account'
        )
    END;

    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM journal_entries je
            INNER JOIN chart_of_accounts coa
                ON coa.id = NEW.account_id
            WHERE je.id = NEW.journal_entry_id
              AND je.entry_source = 'manual'
              AND coa.allow_manual_posting = 0
        )
        THEN RAISE(
            ABORT,
            'Manual journals cannot use this account'
        )
    END;
END;


-- ============================================================
-- END OF SECTION 1A
-- ============================================================

-- ============================================================
-- SECTION 1B: PERIOD AND REVERSAL SAFEGUARDS
-- ============================================================

-- A period may move from open to closed, then closed to locked.
-- Periods cannot be reopened or unlocked.

CREATE TRIGGER trg_accounting_periods_validate_status_transition
BEFORE UPDATE OF status ON accounting_periods
WHEN NEW.status <> OLD.status
BEGIN
    SELECT CASE
        WHEN OLD.status = 'locked'
        THEN RAISE(
            ABORT,
            'Locked accounting periods cannot change status'
        )
    END;

    SELECT CASE
        WHEN OLD.status = 'closed'
             AND NEW.status <> 'locked'
        THEN RAISE(
            ABORT,
            'Closed periods can only be locked'
        )
    END;

    SELECT CASE
        WHEN OLD.status = 'open'
             AND NEW.status <> 'closed'
        THEN RAISE(
            ABORT,
            'Open periods can only be closed'
        )
    END;

    SELECT CASE
        WHEN NEW.status = 'closed'
             AND (
                 NEW.closed_by IS NULL
                 OR NEW.closed_at IS NULL
             )
        THEN RAISE(
            ABORT,
            'Closing a period requires a user and timestamp'
        )
    END;

    SELECT CASE
        WHEN NEW.status = 'locked'
             AND (
                 NEW.closed_by IS NULL
                 OR NEW.closed_at IS NULL
                 OR NEW.locked_at IS NULL
             )
        THEN RAISE(
            ABORT,
            'Locking a period requires closure and lock details'
        )
    END;

    SELECT CASE
        WHEN OLD.status = 'open'
             AND EXISTS (
                 SELECT 1
                 FROM journal_entries je
                 WHERE je.period_id = OLD.id
                   AND je.status = 'draft'
             )
        THEN RAISE(
            ABORT,
            'Draft journals must be posted or voided before closing the period'
        )
    END;
END;


-- A reversal must reference an existing posted journal.
-- A reversal cannot itself reverse another reversal.

CREATE TRIGGER trg_journal_entries_validate_reversal_insert
BEFORE INSERT ON journal_entries
WHEN NEW.reversal_of_entry_id IS NOT NULL
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries original
            WHERE original.id = NEW.reversal_of_entry_id
              AND original.status = 'posted'
              AND original.reversal_of_entry_id IS NULL
        )
        THEN RAISE(
            ABORT,
            'A reversal must reference an original posted journal'
        )
    END;

    SELECT CASE
        WHEN NEW.entry_source <> 'reversal'
        THEN RAISE(
            ABORT,
            'Reversal journals must use the reversal source'
        )
    END;
END;


-- Source document references cannot change after a journal is posted.

CREATE TRIGGER trg_journal_entries_posted_source_reference_immutable
BEFORE UPDATE OF reference_type, reference_id ON journal_entries
WHEN OLD.status = 'posted'
     AND (
         NEW.reference_type IS NOT OLD.reference_type
         OR NEW.reference_id IS NOT OLD.reference_id
     )
BEGIN
    SELECT RAISE(
        ABORT,
        'Posted journal source references cannot be changed'
    );
END;


-- Reversal references cannot be changed after creation.

CREATE TRIGGER trg_journal_entries_reversal_reference_immutable
BEFORE UPDATE OF reversal_of_entry_id ON journal_entries
WHEN NEW.reversal_of_entry_id IS NOT OLD.reversal_of_entry_id
BEGIN
    SELECT RAISE(
        ABORT,
        'A journal reversal reference cannot be changed'
    );
END;


-- A reversal must contain exactly the opposite lines
-- of its original journal before it can be posted.

CREATE TRIGGER trg_journal_entries_validate_reversal_balance
BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status = 'posted'
     AND NEW.reversal_of_entry_id IS NOT NULL
BEGIN
    SELECT CASE
        WHEN NEW.entry_source <> 'reversal'
        THEN RAISE(
            ABORT,
            'Reversal journal source is invalid'
        )
    END;

    SELECT CASE
        WHEN (
            SELECT COUNT(*)
            FROM journal_entry_lines
            WHERE journal_entry_id = OLD.id
        ) <> (
            SELECT COUNT(*)
            FROM journal_entry_lines
            WHERE journal_entry_id = NEW.reversal_of_entry_id
        )
        THEN RAISE(
            ABORT,
            'Reversal must contain the same number of lines as the original'
        )
    END;

    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM journal_entry_lines original_line
            WHERE original_line.journal_entry_id = NEW.reversal_of_entry_id
              AND NOT EXISTS (
                  SELECT 1
                  FROM journal_entry_lines reversal_line
                  WHERE reversal_line.journal_entry_id = OLD.id
                    AND reversal_line.account_id = original_line.account_id
                    AND reversal_line.customer_id IS original_line.customer_id
                    AND reversal_line.supplier_id IS original_line.supplier_id
                    AND reversal_line.debit_paisa = original_line.credit_paisa
                    AND reversal_line.credit_paisa = original_line.debit_paisa
              )
        )
        THEN RAISE(
            ABORT,
            'Reversal lines must exactly invert the original journal'
        )
    END;
END;


-- Prevent longer account hierarchy cycles, not just self-parenting.

CREATE TRIGGER trg_chart_of_accounts_prevent_parent_cycle_insert
BEFORE INSERT ON chart_of_accounts
WHEN NEW.parent_account_id IS NOT NULL
BEGIN
    SELECT CASE
        WHEN EXISTS (
            WITH RECURSIVE ancestors(id, parent_account_id) AS (
                SELECT id, parent_account_id
                FROM chart_of_accounts
                WHERE id = NEW.parent_account_id

                UNION ALL

                SELECT coa.id, coa.parent_account_id
                FROM chart_of_accounts coa
                INNER JOIN ancestors a
                    ON coa.id = a.parent_account_id
            )
            SELECT 1
            FROM ancestors
            WHERE id = NEW.id
        )
        THEN RAISE(
            ABORT,
            'Account hierarchy cannot contain a cycle'
        )
    END;
END;


CREATE TRIGGER trg_chart_of_accounts_prevent_parent_cycle_update
BEFORE UPDATE OF parent_account_id ON chart_of_accounts
WHEN NEW.parent_account_id IS NOT NULL
BEGIN
    SELECT CASE
        WHEN NEW.parent_account_id = OLD.id
        THEN RAISE(
            ABORT,
            'An account cannot be its own parent'
        )
    END;

    SELECT CASE
        WHEN EXISTS (
            WITH RECURSIVE descendants(id, parent_account_id) AS (
                SELECT id, parent_account_id
                FROM chart_of_accounts
                WHERE id = NEW.parent_account_id

                UNION ALL

                SELECT coa.id, coa.parent_account_id
                FROM chart_of_accounts coa
                INNER JOIN descendants d
                    ON coa.id = d.parent_account_id
            )
            SELECT 1
            FROM descendants
            WHERE id = OLD.id
        )
        THEN RAISE(
            ABORT,
            'Account hierarchy cannot contain a cycle'
        )
    END;
END;


-- ============================================================
-- END OF SECTION 1B
-- ============================================================

-- ============================================================
-- SECTION 1C: STRICT REVERSAL LINE MATCHING
-- ============================================================

DROP TRIGGER trg_journal_entries_validate_reversal_balance;

CREATE TRIGGER trg_journal_entries_validate_reversal_balance
BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status = 'posted'
BEGIN
    SELECT CASE
        WHEN NEW.entry_source = 'reversal'
             AND NEW.reversal_of_entry_id IS NULL
        THEN RAISE(
            ABORT,
            'A reversal journal must reference its original journal'
        )
    END;

    SELECT CASE
        WHEN NEW.reversal_of_entry_id IS NOT NULL
             AND NEW.entry_source <> 'reversal'
        THEN RAISE(
            ABORT,
            'A reversal journal must use the reversal source'
        )
    END;

    SELECT CASE
        WHEN NEW.reversal_of_entry_id IS NOT NULL
             AND (
                 SELECT COUNT(*)
                 FROM journal_entry_lines
                 WHERE journal_entry_id = OLD.id
             ) <> (
                 SELECT COUNT(*)
                 FROM journal_entry_lines
                 WHERE journal_entry_id = NEW.reversal_of_entry_id
             )
        THEN RAISE(
            ABORT,
            'Reversal must contain the same number of lines as the original'
        )
    END;

    SELECT CASE
        WHEN NEW.reversal_of_entry_id IS NOT NULL
             AND EXISTS (
                 SELECT 1
                 FROM journal_entry_lines original_line
                 WHERE original_line.journal_entry_id = NEW.reversal_of_entry_id
                 GROUP BY
                     original_line.account_id,
                     original_line.customer_id,
                     original_line.supplier_id,
                     original_line.debit_paisa,
                     original_line.credit_paisa
                 HAVING COUNT(*) <> (
                     SELECT COUNT(*)
                     FROM journal_entry_lines reversal_line
                     WHERE reversal_line.journal_entry_id = OLD.id
                       AND reversal_line.account_id = original_line.account_id
                       AND reversal_line.customer_id IS original_line.customer_id
                       AND reversal_line.supplier_id IS original_line.supplier_id
                       AND reversal_line.debit_paisa = original_line.credit_paisa
                       AND reversal_line.credit_paisa = original_line.debit_paisa
                 )
             )
        THEN RAISE(
            ABORT,
            'Reversal lines must exactly and uniquely invert the original journal'
        )
    END;
END;

-- ============================================================
-- END OF SECTION 1C
-- ============================================================


-- ============================================================
-- 1D. ADDITIONAL ACCOUNTING PERIOD SAFEGUARDS
-- ============================================================

-- New accounting periods must always begin in the open state.

CREATE TRIGGER trg_accounting_periods_insert_open_only
BEFORE INSERT ON accounting_periods
WHEN NEW.status <> 'open'
BEGIN
    SELECT RAISE(
        ABORT,
        'New accounting periods must start as open'
    );
END;


-- Closed and locked periods cannot have their date boundaries changed.

CREATE TRIGGER trg_accounting_periods_closed_dates_immutable
BEFORE UPDATE OF start_date, end_date ON accounting_periods
WHEN OLD.status IN ('closed', 'locked')
     AND (
         NEW.start_date <> OLD.start_date
         OR NEW.end_date <> OLD.end_date
     )
BEGIN
    SELECT RAISE(
        ABORT,
        'Closed accounting period dates cannot be changed'
    );
END;


-- Closure audit details cannot be rewritten after closure.

CREATE TRIGGER trg_accounting_periods_closure_metadata_immutable
BEFORE UPDATE OF closed_by, closed_at ON accounting_periods
WHEN OLD.status IN ('closed', 'locked')
     AND (
         NEW.closed_by IS NOT OLD.closed_by
         OR NEW.closed_at IS NOT OLD.closed_at
     )
BEGIN
    SELECT RAISE(
        ABORT,
        'Accounting period closure details are immutable'
    );
END;


-- No field of a locked accounting period may be modified.

CREATE TRIGGER trg_accounting_periods_locked_immutable_update
BEFORE UPDATE ON accounting_periods
WHEN OLD.status = 'locked'
BEGIN
    SELECT RAISE(
        ABORT,
        'Locked accounting periods cannot be modified'
    );
END;


-- Closed and locked accounting periods cannot be deleted.

CREATE TRIGGER trg_accounting_periods_closed_no_delete
BEFORE DELETE ON accounting_periods
WHEN OLD.status IN ('closed', 'locked')
BEGIN
    SELECT RAISE(
        ABORT,
        'Closed or locked accounting periods cannot be deleted'
    );
END;


-- ============================================================
-- SECTION 1E: JOURNAL LINE AND ACCOUNT HISTORY SAFEGUARDS
-- ============================================================

-- System-generated journals may use accounts that prohibit
-- manual posting. Apply the same rules to line updates as inserts.

DROP TRIGGER IF EXISTS trg_journal_entry_lines_validate_update;

CREATE TRIGGER trg_journal_entry_lines_validate_update
BEFORE UPDATE ON journal_entry_lines
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = OLD.journal_entry_id
              AND je.status = 'draft'
        )
        OR NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = NEW.journal_entry_id
              AND je.status = 'draft'
        )
        THEN RAISE(
            ABORT,
            'Journal lines can only be changed while their journals are drafts'
        )
    END;

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM chart_of_accounts coa
            WHERE coa.id = NEW.account_id
              AND coa.status = 'active'
        )
        THEN RAISE(
            ABORT,
            'Journal line requires an active account'
        )
    END;

    SELECT CASE
        WHEN EXISTS (
            SELECT 1
            FROM journal_entries je
            INNER JOIN chart_of_accounts coa
                ON coa.id = NEW.account_id
            WHERE je.id = NEW.journal_entry_id
              AND je.entry_source = 'manual'
              AND coa.allow_manual_posting = 0
        )
        THEN RAISE(
            ABORT,
            'Manual journals cannot use this account'
        )
    END;
END;


-- Account identity and classification cannot be rewritten
-- after the account has appeared in a posted journal.

CREATE TRIGGER trg_chart_of_accounts_protect_posted_history
BEFORE UPDATE OF
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type
ON chart_of_accounts
WHEN EXISTS (
    SELECT 1
    FROM journal_entry_lines jel
    INNER JOIN journal_entries je
        ON je.id = jel.journal_entry_id
    WHERE jel.account_id = OLD.id
      AND je.status = 'posted'
)
AND (
       NEW.account_code IS NOT OLD.account_code
    OR NEW.account_name IS NOT OLD.account_name
    OR NEW.account_type IS NOT OLD.account_type
    OR NEW.normal_balance IS NOT OLD.normal_balance
    OR NEW.parent_account_id IS NOT OLD.parent_account_id
    OR NEW.is_control_account IS NOT OLD.is_control_account
    OR NEW.control_type IS NOT OLD.control_type
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Account identity and classification cannot change after posted journal usage'
    );
END;


-- ============================================================
-- SECTION 1F: LEAF ACCOUNT POSTING SAFEGUARDS
-- ============================================================

-- Journal lines must use leaf accounts, not parent accounts.

CREATE TRIGGER trg_journal_entry_lines_require_leaf_insert
BEFORE INSERT ON journal_entry_lines
WHEN EXISTS (
    SELECT 1
    FROM chart_of_accounts child
    WHERE child.parent_account_id = NEW.account_id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Journal lines must use leaf accounts, not parent accounts'
    );
END;


CREATE TRIGGER trg_journal_entry_lines_require_leaf_update
BEFORE UPDATE OF account_id ON journal_entry_lines
WHEN EXISTS (
    SELECT 1
    FROM chart_of_accounts child
    WHERE child.parent_account_id = NEW.account_id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Journal lines must use leaf accounts, not parent accounts'
    );
END;


-- Recheck leaf-account status immediately before posting.
-- This also protects draft journals created before an account
-- acquired a child account.

CREATE TRIGGER trg_journal_entries_require_leaf_accounts
BEFORE UPDATE OF status ON journal_entries
WHEN NEW.status = 'posted'
AND EXISTS (
    SELECT 1
    FROM journal_entry_lines jel
    INNER JOIN chart_of_accounts child
        ON child.parent_account_id = jel.account_id
    WHERE jel.journal_entry_id = NEW.id
)
BEGIN
    SELECT RAISE(
        ABORT,
        'Journal cannot be posted because it contains a parent account'
    );
END;


-- An account with posted journal history cannot become a
-- parent account by receiving a new child.

CREATE TRIGGER trg_chart_of_accounts_protect_posted_parent_insert
BEFORE INSERT ON chart_of_accounts
WHEN NEW.parent_account_id IS NOT NULL
AND EXISTS (
    SELECT 1
    FROM journal_entry_lines jel
    INNER JOIN journal_entries je
        ON je.id = jel.journal_entry_id
    WHERE jel.account_id = NEW.parent_account_id
      AND je.status = 'posted'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'An account with posted journal history cannot become a parent account'
    );
END;


CREATE TRIGGER trg_chart_of_accounts_protect_posted_parent_update
BEFORE UPDATE OF parent_account_id ON chart_of_accounts
WHEN NEW.parent_account_id IS NOT NULL
AND NEW.parent_account_id IS NOT OLD.parent_account_id
AND EXISTS (
    SELECT 1
    FROM journal_entry_lines jel
    INNER JOIN journal_entries je
        ON je.id = jel.journal_entry_id
    WHERE jel.account_id = NEW.parent_account_id
      AND je.status = 'posted'
)
BEGIN
    SELECT RAISE(
        ABORT,
        'An account with posted journal history cannot become a parent account'
    );
END;

-- ============================================================
-- END OF SECTION 1F
-- ============================================================


-- ============================================================
-- SECTION 2A: INITIAL CHART OF ACCOUNTS
-- ============================================================

-- Parent accounts are organizational accounts.
-- Journal entries must use leaf accounts only.
--
-- Normal balances:
-- Assets and Expenses = Debit
-- Liabilities, Equity and Income = Credit


-- ------------------------------------------------------------
-- LEVEL 1: ROOT ACCOUNTS
-- ------------------------------------------------------------

INSERT INTO chart_of_accounts (
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type,
    allow_manual_posting
)
VALUES
    ('1000', 'Assets', 'asset', 'debit', NULL, 0, NULL, 0),
    ('2000', 'Liabilities', 'liability', 'credit', NULL, 0, NULL, 0),
    ('3000', 'Equity', 'equity', 'credit', NULL, 0, NULL, 0),
    ('4000', 'Income', 'income', 'credit', NULL, 0, NULL, 0),
    ('5000', 'Cost of Goods Sold', 'expense', 'debit', NULL, 0, NULL, 0),
    ('6000', 'Expenses', 'expense', 'debit', NULL, 0, NULL, 0);


-- ------------------------------------------------------------
-- LEVEL 2: GROUP ACCOUNTS
-- ------------------------------------------------------------

INSERT INTO chart_of_accounts (
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type,
    allow_manual_posting
)
SELECT
    seed.account_code,
    seed.account_name,
    seed.account_type,
    seed.normal_balance,
    parent.id,
    0,
    NULL,
    0
FROM (
    SELECT '1100' AS account_code, 'Current Assets' AS account_name,
           'asset' AS account_type, 'debit' AS normal_balance,
           '1000' AS parent_code

    UNION ALL
    SELECT '1200', 'Non-current Assets', 'asset', 'debit', '1000'

    UNION ALL
    SELECT '2100', 'Current Liabilities', 'liability', 'credit', '2000'
) AS seed
INNER JOIN chart_of_accounts parent
    ON parent.account_code = seed.parent_code;


-- ------------------------------------------------------------
-- LEVEL 3: SUB-GROUP ACCOUNTS
-- ------------------------------------------------------------

INSERT INTO chart_of_accounts (
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type,
    allow_manual_posting
)
SELECT
    seed.account_code,
    seed.account_name,
    seed.account_type,
    seed.normal_balance,
    parent.id,
    0,
    NULL,
    0
FROM (
    SELECT '1110' AS account_code,
           'Cash and Cash Equivalents' AS account_name,
           'asset' AS account_type,
           'debit' AS normal_balance,
           '1100' AS parent_code
) AS seed
INNER JOIN chart_of_accounts parent
    ON parent.account_code = seed.parent_code;


-- ------------------------------------------------------------
-- LEVEL 4: CASH AND BANK CONTROL ACCOUNTS
-- ------------------------------------------------------------

INSERT INTO chart_of_accounts (
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type,
    allow_manual_posting
)
SELECT
    seed.account_code,
    seed.account_name,
    'asset',
    'debit',
    parent.id,
    1,
    seed.control_type,
    0
FROM (
    SELECT '1111' AS account_code,
           'Cash on Hand' AS account_name,
           'cash' AS control_type

    UNION ALL

    SELECT '1112', 'Bank Account', 'bank'
) AS seed
INNER JOIN chart_of_accounts parent
    ON parent.account_code = '1110';


-- ------------------------------------------------------------
-- LEVEL 4: OTHER CONTROL ACCOUNTS
-- ------------------------------------------------------------

INSERT INTO chart_of_accounts (
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type,
    allow_manual_posting
)
SELECT
    seed.account_code,
    seed.account_name,
    seed.account_type,
    seed.normal_balance,
    parent.id,
    1,
    seed.control_type,
    0
FROM (
    SELECT '1120' AS account_code,
           'Accounts Receivable' AS account_name,
           'asset' AS account_type,
           'debit' AS normal_balance,
           'accounts_receivable' AS control_type,
           '1100' AS parent_code

    UNION ALL
    SELECT '1130', 'Inventory', 'asset', 'debit',
           'inventory', '1100'

    UNION ALL
    SELECT '1140', 'Tax Receivable', 'asset', 'debit',
           'tax_receivable', '1100'

    UNION ALL
    SELECT '2110', 'Accounts Payable', 'liability', 'credit',
           'accounts_payable', '2100'

    UNION ALL
    SELECT '2120', 'Tax Payable', 'liability', 'credit',
           'tax_payable', '2100'

    UNION ALL
    SELECT '2130', 'Goods Received Not Invoiced',
           'liability', 'credit',
           'goods_received_not_invoiced', '2100'
) AS seed
INNER JOIN chart_of_accounts parent
    ON parent.account_code = seed.parent_code;


-- ------------------------------------------------------------
-- LEVEL 4: PROPERTY AND EQUIPMENT
-- ------------------------------------------------------------

INSERT INTO chart_of_accounts (
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type,
    allow_manual_posting
)
SELECT
    '1210',
    'Property and Equipment',
    'asset',
    'debit',
    parent.id,
    0,
    NULL,
    1
FROM chart_of_accounts parent
WHERE parent.account_code = '1200';


-- ------------------------------------------------------------
-- LEVEL 2: EQUITY, INCOME AND EXPENSE LEAF ACCOUNTS
-- ------------------------------------------------------------

INSERT INTO chart_of_accounts (
    account_code,
    account_name,
    account_type,
    normal_balance,
    parent_account_id,
    is_control_account,
    control_type,
    allow_manual_posting
)
SELECT
    seed.account_code,
    seed.account_name,
    seed.account_type,
    seed.normal_balance,
    parent.id,
    0,
    NULL,
    1
FROM (
    SELECT '3100' AS account_code,
           'Owner''s Capital' AS account_name,
           'equity' AS account_type,
           'credit' AS normal_balance,
           '3000' AS parent_code

    UNION ALL
    SELECT '3200', 'Retained Earnings', 'equity', 'credit', '3000'

    UNION ALL
    SELECT '4100', 'Sales Revenue', 'income', 'credit', '4000'

    UNION ALL
    SELECT '4200', 'Other Income', 'income', 'credit', '4000'

    UNION ALL
    SELECT '5100', 'Cost of Goods Sold', 'expense', 'debit', '5000'

    UNION ALL
    SELECT '6100', 'Salaries Expense', 'expense', 'debit', '6000'

    UNION ALL
    SELECT '6200', 'Rent Expense', 'expense', 'debit', '6000'

    UNION ALL
    SELECT '6300', 'Utilities Expense', 'expense', 'debit', '6000'

    UNION ALL
    SELECT '6400', 'Bank Charges', 'expense', 'debit', '6000'

    UNION ALL
    SELECT '6500', 'Other Operating Expenses', 'expense', 'debit', '6000'
) AS seed
INNER JOIN chart_of_accounts parent
    ON parent.account_code = seed.parent_code;


-- ============================================================
-- END OF SECTION 2A
-- ============================================================


-- ============================================================
-- SECTION 2B: CASH AND BANK ACCOUNT RECORDS
-- ============================================================

CREATE TABLE financial_accounts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    account_type TEXT NOT NULL UNIQUE
        CHECK (account_type IN ('cash', 'bank')),

    ledger_account_id INTEGER NOT NULL UNIQUE,

    bank_name TEXT,
    account_title TEXT,
    account_number TEXT,
    branch_name TEXT,
    iban TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (ledger_account_id)
        REFERENCES chart_of_accounts(id)
        ON DELETE RESTRICT,

    CHECK (
        account_type = 'bank'
        OR (
            bank_name IS NULL
            AND account_title IS NULL
            AND account_number IS NULL
            AND branch_name IS NULL
            AND iban IS NULL
        )
    ),

    CHECK (
        bank_name IS NULL OR length(trim(bank_name)) > 0
    ),

    CHECK (
        account_title IS NULL OR length(trim(account_title)) > 0
    ),

    CHECK (
        account_number IS NULL OR length(trim(account_number)) > 0
    ),

    CHECK (
        branch_name IS NULL OR length(trim(branch_name)) > 0
    ),

    CHECK (
        iban IS NULL OR length(trim(iban)) > 0
    )
);


CREATE INDEX idx_financial_accounts_ledger
ON financial_accounts(ledger_account_id);


-- Each financial account must link to its matching
-- active control account in the chart of accounts.

CREATE TRIGGER trg_financial_accounts_validate_insert
BEFORE INSERT ON financial_accounts
BEGIN
    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM chart_of_accounts coa
            WHERE coa.id = NEW.ledger_account_id
              AND coa.status = 'active'
              AND coa.is_control_account = 1
              AND coa.control_type = NEW.account_type
        )
        THEN RAISE(
            ABORT,
            'Financial account must link to its matching active control account'
        )
    END;

    SELECT CASE
        WHEN (
            SELECT COUNT(*)
            FROM financial_accounts
        ) >= 2
        THEN RAISE(
            ABORT,
            'Only two financial account records are permitted'
        )
    END;
END;


-- The account type and ledger mapping are permanent.
-- Bank details may still be updated.

CREATE TRIGGER trg_financial_accounts_protect_mapping
BEFORE UPDATE OF account_type, ledger_account_id
ON financial_accounts
WHEN
    NEW.account_type IS NOT OLD.account_type
    OR NEW.ledger_account_id IS NOT OLD.ledger_account_id
BEGIN
    SELECT RAISE(
        ABORT,
        'Financial account type and ledger mapping cannot be changed'
    );
END;


-- The two core financial account records cannot be deleted.

CREATE TRIGGER trg_financial_accounts_prevent_delete
BEFORE DELETE ON financial_accounts
BEGIN
    SELECT RAISE(
        ABORT,
        'Core financial account records cannot be deleted'
    );
END;


-- ------------------------------------------------------------
-- INITIAL CASH AND BANK RECORDS
-- ------------------------------------------------------------

INSERT INTO financial_accounts (
    account_type,
    ledger_account_id
)
SELECT
    'cash',
    id
FROM chart_of_accounts
WHERE account_code = '1111'
  AND control_type = 'cash';


INSERT INTO financial_accounts (
    account_type,
    ledger_account_id
)
SELECT
    'bank',
    id
FROM chart_of_accounts
WHERE account_code = '1112'
  AND control_type = 'bank';


-- ============================================================
-- END OF SECTION 2B
-- ============================================================


-- ============================================================
-- SECTION 2C: ACCOUNTING SOURCE LINKS
-- ============================================================
-- Links each eligible operational accounting event to exactly
-- one posted journal entry.
--
-- Operational tables remain the source of truth.
-- Polymorphic source references are validated by triggers.
-- ============================================================

CREATE TABLE accounting_source_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    source_type TEXT NOT NULL
        CHECK (
            source_type IN (
                'invoice',
                'payment',
                'refund',
                'goods_receipt',
                'supplier_bill'
            )
        ),

    source_id INTEGER NOT NULL
        CHECK (source_id > 0),

    event_type TEXT NOT NULL
        CHECK (
            (source_type = 'invoice'
                AND event_type = 'invoice_issued')
            OR
            (source_type = 'payment'
                AND event_type IN (
                    'payment_succeeded',
                    'bank_transfer_verified',
                    'cod_collected'
                ))
            OR
            (source_type = 'refund'
                AND event_type = 'refund_succeeded')
            OR
            (source_type = 'goods_receipt'
                AND event_type = 'goods_receipt_completed')
            OR
            (source_type = 'supplier_bill'
                AND event_type = 'supplier_bill_approved')
        ),

    journal_entry_id INTEGER NOT NULL UNIQUE,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (source_type, source_id),

    FOREIGN KEY (journal_entry_id)
        REFERENCES journal_entries(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_accounting_source_links_source
ON accounting_source_links(source_type, source_id);


CREATE INDEX idx_accounting_source_links_event
ON accounting_source_links(event_type);


-- A source link may only point to a posted journal with the
-- correct accounting source and an eligible operational event.

CREATE TRIGGER trg_accounting_source_links_validate_insert
BEFORE INSERT ON accounting_source_links
BEGIN

    -- Journal must exist, be posted, and have the correct source.

    SELECT CASE
        WHEN NOT EXISTS (
            SELECT 1
            FROM journal_entries je
            WHERE je.id = NEW.journal_entry_id
              AND je.status = 'posted'
              AND (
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
              )
        )
        THEN RAISE(
            ABORT,
            'Source link requires a posted journal with matching entry source'
        )
    END;


    -- Invoice must exist and have been issued.

    SELECT CASE
        WHEN NEW.source_type = 'invoice'
         AND NOT EXISTS (
            SELECT 1
            FROM invoices i
            WHERE i.id = NEW.source_id
              AND i.invoice_status = 'issued'
        )
        THEN RAISE(
            ABORT,
            'Only issued invoices can be linked to accounting'
        )
    END;


    -- Payment must be successful and have its matching
    -- immutable payment event.

    SELECT CASE
        WHEN NEW.source_type = 'payment'
         AND NOT EXISTS (
            SELECT 1
            FROM payments p
            INNER JOIN payment_events pe
                ON pe.payment_id = p.id
          WHERE p.id = NEW.source_id
  AND p.payment_status = 'succeeded'
  AND pe.event_type = NEW.event_type
  AND pe.refund_id IS NULL
  AND (
        (p.payment_method = 'online'
            AND NEW.event_type = 'payment_succeeded')
     OR (p.payment_method = 'bank_transfer'
            AND NEW.event_type = 'bank_transfer_verified')
     OR (p.payment_method = 'cod'
            AND NEW.event_type = 'cod_collected')
  )
        )
        THEN RAISE(
            ABORT,
            'Payment must be successful and have its matching payment event'
        )
    END;


    -- Refund must be successful and have a matching
    -- immutable refund-success event.

    SELECT CASE
        WHEN NEW.source_type = 'refund'
         AND NOT EXISTS (
            SELECT 1
            FROM refunds r
            INNER JOIN payment_events pe
                ON pe.refund_id = r.id
               AND pe.payment_id = r.payment_id
            WHERE r.id = NEW.source_id
              AND r.refund_status = 'succeeded'
              AND pe.event_type = 'refund_succeeded'
        )
        THEN RAISE(
            ABORT,
            'Refund must be successful and have its matching refund event'
        )
    END;


    -- Only completed goods receipts can be accounted for.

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

END;


-- Source links cannot be changed after creation.

CREATE TRIGGER trg_accounting_source_links_prevent_update
BEFORE UPDATE ON accounting_source_links
BEGIN
    SELECT RAISE(
        ABORT,
        'Accounting source links are immutable'
    );
END;


-- Source links cannot be deleted.

CREATE TRIGGER trg_accounting_source_links_prevent_delete
BEFORE DELETE ON accounting_source_links
BEGIN
    SELECT RAISE(
        ABORT,
        'Accounting source links cannot be deleted'
    );
END;



-- ============================================================
-- SECTION 2D: SUPPLIER BILLS
-- ============================================================

-- Supplier invoices are recorded against accepted goods.
-- Payment status and outstanding balances will be derived
-- from supplier payment allocations in a later section.

CREATE TABLE supplier_bills (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    bill_number TEXT NOT NULL UNIQUE,

    supplier_id INTEGER NOT NULL,

    supplier_invoice_number TEXT NOT NULL,

    bill_date TEXT NOT NULL,
    due_date TEXT,

    currency_code TEXT NOT NULL DEFAULT 'PKR',

    subtotal_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (subtotal_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (
            discount_paisa >= 0
            AND discount_paisa <= subtotal_paisa
        ),

    tax_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (tax_paisa >= 0),

    shipping_cost_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (shipping_cost_paisa >= 0),

    other_charges_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (other_charges_paisa >= 0),

    grand_total_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (
            grand_total_paisa =
                subtotal_paisa
                - discount_paisa
                + tax_paisa
                + shipping_cost_paisa
                + other_charges_paisa
        ),

    status TEXT NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'approved', 'voided')),

    notes TEXT,

    created_by INTEGER NOT NULL,
    approved_by INTEGER,
    approved_at TEXT,

    voided_by INTEGER,
    voided_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (supplier_id, supplier_invoice_number),

    CHECK (length(trim(bill_number)) > 0),
    CHECK (length(trim(supplier_invoice_number)) > 0),
    CHECK (length(trim(currency_code)) > 0),

    CHECK (
        (status = 'draft'
            AND approved_by IS NULL
            AND approved_at IS NULL
            AND voided_by IS NULL
            AND voided_at IS NULL)

        OR

        (status = 'approved'
            AND approved_by IS NOT NULL
            AND approved_at IS NOT NULL
            AND voided_by IS NULL
            AND voided_at IS NULL)

        OR

        (status = 'voided'
            AND approved_by IS NULL
            AND approved_at IS NULL
            AND voided_by IS NOT NULL
            AND voided_at IS NOT NULL)
    ),

    FOREIGN KEY (supplier_id)
        REFERENCES suppliers(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (created_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (approved_by)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (voided_by)
        REFERENCES users(id)
        ON DELETE RESTRICT
);


CREATE TABLE supplier_bill_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    supplier_bill_id INTEGER NOT NULL,

    goods_receipt_item_id INTEGER NOT NULL,

    quantity_billed INTEGER NOT NULL
        CHECK (quantity_billed > 0),

    unit_cost_paisa INTEGER NOT NULL
        CHECK (unit_cost_paisa >= 0),

    discount_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (
            discount_paisa >= 0
            AND discount_paisa <=
                quantity_billed * unit_cost_paisa
        ),

    tax_paisa INTEGER NOT NULL DEFAULT 0
        CHECK (tax_paisa >= 0),

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (supplier_bill_id, goods_receipt_item_id),

    FOREIGN KEY (supplier_bill_id)
        REFERENCES supplier_bills(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (goods_receipt_item_id)
        REFERENCES goods_receipt_items(id)
        ON DELETE RESTRICT
);


CREATE INDEX idx_supplier_bills_supplier
ON supplier_bills(supplier_id, bill_date);

CREATE INDEX idx_supplier_bills_status
ON supplier_bills(status, bill_date);

CREATE INDEX idx_supplier_bill_items_bill
ON supplier_bill_items(supplier_bill_id);

CREATE INDEX idx_supplier_bill_items_receipt
ON supplier_bill_items(goods_receipt_item_id);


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
        WHEN (
            SELECT COUNT(*)
            FROM journal_entries AS journal
            WHERE journal.entry_source = 'purchase'
              AND journal.reference_type = 'supplier_bill'
              AND journal.reference_id = NEW.id
              AND journal.status = 'posted'
        ) <> 1
        THEN RAISE(
            ABORT,
            'Exactly one matching posted supplier bill journal is required'
        )
    END;

END;





-- Automatically create the immutable accounting source link
-- immediately after successful supplier bill approval.

CREATE TRIGGER trg_supplier_bills_create_accounting_source_link
AFTER UPDATE OF status ON supplier_bills
WHEN OLD.status = 'draft'
 AND NEW.status = 'approved'
BEGIN
    INSERT INTO accounting_source_links (
        source_type,
        source_id,
        event_type,
        journal_entry_id
    )
    SELECT
        'supplier_bill',
        NEW.id,
        'supplier_bill_approved',
        journal.id
    FROM journal_entries AS journal
    WHERE journal.entry_source = 'purchase'
      AND journal.reference_type = 'supplier_bill'
      AND journal.reference_id = NEW.id
      AND journal.status = 'posted';
END;

-- End of Section 2D supplier bill safeguards.

