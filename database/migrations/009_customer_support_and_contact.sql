
-- ============================================================
-- Migration 009: Customer Support and Contact Management
-- Mehran Autos Ecommerce
-- ============================================================

-- 1. SUPPORT TICKETS

CREATE TABLE support_tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    ticket_number TEXT NOT NULL UNIQUE,

    customer_id INTEGER NOT NULL,
    order_id INTEGER,
    product_id INTEGER,

    subject TEXT NOT NULL
        CHECK (length(trim(subject)) > 0),

    category TEXT NOT NULL
        CHECK (category IN (
            'order',
            'payment',
            'shipping',
            'return',
            'refund',
            'product',
            'account',
            'technical',
            'general',
            'other'
        )),

    description TEXT NOT NULL
        CHECK (length(trim(description)) > 0),

    priority TEXT NOT NULL DEFAULT 'normal'
        CHECK (priority IN (
            'low',
            'normal',
            'high',
            'urgent'
        )),

    status TEXT NOT NULL DEFAULT 'open'
        CHECK (status IN (
            'open',
            'in_progress',
            'pending_customer',
            'pending_staff',
            'resolved',
            'closed'
        )),

    assigned_to INTEGER,

    resolved_at TEXT,
    closed_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TEXT,

    UNIQUE (id, customer_id),

    FOREIGN KEY (customer_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (order_id, customer_id)
        REFERENCES orders(id, user_id)
        ON DELETE RESTRICT,

    FOREIGN KEY (product_id)
        REFERENCES products(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (assigned_to)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_support_tickets_customer
ON support_tickets(customer_id);

CREATE INDEX idx_support_tickets_order
ON support_tickets(order_id);

CREATE INDEX idx_support_tickets_product
ON support_tickets(product_id);

CREATE INDEX idx_support_tickets_status
ON support_tickets(status);

CREATE INDEX idx_support_tickets_priority
ON support_tickets(priority);

CREATE INDEX idx_support_tickets_category
ON support_tickets(category);

CREATE INDEX idx_support_tickets_assigned
ON support_tickets(assigned_to);

CREATE INDEX idx_support_tickets_created
ON support_tickets(created_at);

CREATE INDEX idx_support_tickets_archived
ON support_tickets(archived_at);


-- 2. SUPPORT MESSAGES

CREATE TABLE support_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    ticket_id INTEGER NOT NULL,

    sender_id INTEGER,

    sender_role TEXT NOT NULL
        CHECK (sender_role IN (
            'customer',
            'admin',
            'staff',
            'system'
        )),

    message_type TEXT NOT NULL DEFAULT 'message'
        CHECK (message_type IN (
            'message',
            'internal_note'
        )),

    visibility TEXT NOT NULL DEFAULT 'public'
        CHECK (visibility IN (
            'public',
            'internal'
        )),

    message TEXT NOT NULL
        CHECK (length(trim(message)) > 0),

    attachment_path TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    edited_at TEXT,

    FOREIGN KEY (ticket_id)
        REFERENCES support_tickets(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (sender_id)
        REFERENCES users(id)
        ON DELETE RESTRICT,

    CHECK (
        (sender_role = 'system' AND sender_id IS NULL)
        OR
        (sender_role IN ('customer', 'admin', 'staff')
            AND sender_id IS NOT NULL)
    ),

    CHECK (
        (message_type = 'message' AND visibility = 'public')
        OR
        (message_type = 'internal_note' AND visibility = 'internal')
    )
);

CREATE INDEX idx_support_messages_ticket
ON support_messages(ticket_id);

CREATE INDEX idx_support_messages_sender
ON support_messages(sender_id);

CREATE INDEX idx_support_messages_created
ON support_messages(created_at);

CREATE INDEX idx_support_messages_visibility
ON support_messages(visibility);


-- 3. SUPPORT TICKET EVENTS

CREATE TABLE support_ticket_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    ticket_id INTEGER NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'ticket_created',
            'ticket_assigned',
            'ticket_unassigned',
            'status_changed',
            'priority_changed',
            'customer_message_added',
            'staff_message_added',
            'internal_note_added',
            'ticket_resolved',
            'ticket_reopened',
            'ticket_closed',
            'ticket_archived'
        )),

    old_status TEXT
        CHECK (
            old_status IS NULL
            OR old_status IN (
                'open',
                'in_progress',
                'pending_customer',
                'pending_staff',
                'resolved',
                'closed'
            )
        ),

    new_status TEXT
        CHECK (
            new_status IS NULL
            OR new_status IN (
                'open',
                'in_progress',
                'pending_customer',
                'pending_staff',
                'resolved',
                'closed'
            )
        ),

    description TEXT,

    performed_by INTEGER,

    metadata_json TEXT
        CHECK (
            metadata_json IS NULL
            OR json_valid(metadata_json)
        ),

    event_time TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (ticket_id)
        REFERENCES support_tickets(id)
        ON DELETE RESTRICT,

    FOREIGN KEY (performed_by)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_support_ticket_events_ticket
ON support_ticket_events(ticket_id);

CREATE INDEX idx_support_ticket_events_type
ON support_ticket_events(event_type);

CREATE INDEX idx_support_ticket_events_actor
ON support_ticket_events(performed_by);

CREATE INDEX idx_support_ticket_events_time
ON support_ticket_events(event_time);


-- 4. CONTACT ENQUIRIES

CREATE TABLE contact_enquiries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,

    enquiry_reference TEXT NOT NULL UNIQUE,

    user_id INTEGER,

    name TEXT NOT NULL
        CHECK (length(trim(name)) > 0),

    email TEXT NOT NULL
        CHECK (length(trim(email)) > 0),

    phone TEXT,

    subject TEXT NOT NULL
        CHECK (length(trim(subject)) > 0),

    message TEXT NOT NULL
        CHECK (length(trim(message)) > 0),

    status TEXT NOT NULL DEFAULT 'new'
        CHECK (status IN (
            'new',
            'in_progress',
            'awaiting_customer',
            'resolved',
            'closed',
            'spam'
        )),

    priority TEXT NOT NULL DEFAULT 'normal'
        CHECK (priority IN (
            'low',
            'normal',
            'high',
            'urgent'
        )),

    assigned_to INTEGER,

    admin_notes TEXT,

    responded_at TEXT,
    resolved_at TEXT,

    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    archived_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES users(id)
        ON DELETE SET NULL,

    FOREIGN KEY (assigned_to)
        REFERENCES users(id)
        ON DELETE SET NULL
);

CREATE INDEX idx_contact_enquiries_user
ON contact_enquiries(user_id);

CREATE INDEX idx_contact_enquiries_email
ON contact_enquiries(email);

CREATE INDEX idx_contact_enquiries_status
ON contact_enquiries(status);

CREATE INDEX idx_contact_enquiries_priority
ON contact_enquiries(priority);

CREATE INDEX idx_contact_enquiries_assigned
ON contact_enquiries(assigned_to);

CREATE INDEX idx_contact_enquiries_created
ON contact_enquiries(created_at);

CREATE INDEX idx_contact_enquiries_archived
ON contact_enquiries(archived_at);


-- 5. PREVENT SUPPORT EVENT UPDATES

CREATE TRIGGER prevent_support_ticket_events_update
BEFORE UPDATE ON support_ticket_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Support ticket events cannot be updated'
    );
END;


-- 6. PREVENT SUPPORT EVENT DELETIONS

CREATE TRIGGER prevent_support_ticket_events_delete
BEFORE DELETE ON support_ticket_events
BEGIN
    SELECT RAISE(
        ABORT,
        'Support ticket events cannot be deleted'
    );
END;


-- ============================================================
-- END OF MIGRATION 009
-- ============================================================
