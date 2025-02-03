-- Database Schema for Personal Finance Tracking App
-- SQLite SQL Script

-- ==================================================
-- 1. User Table
-- ==================================================

CREATE TABLE 'user'
(
    user_id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username         TEXT UNIQUE NOT NULL,
    email            TEXT UNIQUE NOT NULL,
    password_hash    TEXT        NOT NULL,
    base_currency_id INTEGER     NOT NULL,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (base_currency_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 2. Currency Table
-- ==================================================

CREATE TABLE currency
(
    currency_id   INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER     NOT NULL,
    name          TEXT        NOT NULL,
    iso_code      TEXT UNIQUE NOT NULL,
    symbol        TEXT,
    exchange_rate REAL        NOT NULL,
    updated_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    display_order INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 3. Account Group Table
-- ==================================================

CREATE TABLE account_group
(
    account_group_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL,
    name             TEXT    NOT NULL,
    description      TEXT,
    display_order    INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 4. Bank Table
-- ==================================================

CREATE TABLE bank
(
    bank_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    name          TEXT    NOT NULL,
    description   TEXT,
    is_active     INTEGER  DEFAULT 1,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    closed_at     DATETIME,
    display_order INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 5. Account Table
-- ==================================================

CREATE TABLE account
(
    account_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL,
    account_group_id INTEGER NOT NULL,
    bank_id          INTEGER,
    name             TEXT    NOT NULL,
    current_balance  REAL     DEFAULT 0.00,
    description      TEXT,
    currency_id      INTEGER NOT NULL,
    include_in_total INTEGER  DEFAULT 1,
    is_active        INTEGER  DEFAULT 1,
    is_visible       INTEGER  DEFAULT 1,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    closed_at        DATETIME,
    display_order    INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_group_id)
        REFERENCES account_group (account_group_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (bank_id)
        REFERENCES bank (bank_id)
        ON DELETE SET NULL,
    FOREIGN KEY (currency_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 6. Card Table
-- ==================================================

CREATE TABLE card
(
    card_id       INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER NOT NULL,
    name          TEXT    NOT NULL,
    card_number   TEXT UNIQUE,
    account_id    INTEGER NOT NULL,
    description   TEXT,
    is_active     INTEGER  DEFAULT 1,
    created_at    DATETIME DEFAULT CURRENT_TIMESTAMP,
    closed_at     DATETIME,
    display_order INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_id)
        REFERENCES account (account_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 7. Category Table
-- ==================================================

CREATE TABLE category
(
    category_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id            INTEGER                                             NOT NULL,
    name               TEXT                                                NOT NULL,
    description        TEXT,
    category_type      TEXT CHECK (category_type IN ('Income', 'Expense')) NOT NULL,
    parent_category_id INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (parent_category_id)
        REFERENCES category (category_id)
        ON DELETE SET NULL
);

-- ==================================================
-- 8. Transaction Table
-- ==================================================

CREATE TABLE 'transaction'
(
    transaction_id                       INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id                              INTEGER                                                NOT NULL,
    transaction_type                     TEXT CHECK (transaction_type IN ('Income', 'Expense')) NOT NULL,
    account_id                           INTEGER                                                NOT NULL,
    card_id                              INTEGER,
    category_id                          INTEGER                                                NOT NULL,
    amount_transaction_currency          REAL                                                   NOT NULL,
    currency_transaction_id              INTEGER                                                NOT NULL,
    amount_account_currency              REAL                                                   NOT NULL,
    currency_account_id                  INTEGER                                                NOT NULL,
    amount_base_currency                 REAL                                                   NOT NULL,
    currency_base_id                     INTEGER                                                NOT NULL,
    exchange_rate_transaction_to_account REAL                                                   NOT NULL,
    exchange_rate_account_to_base        REAL                                                   NOT NULL,
    transaction_date                     DATETIME                                               NOT NULL,
    note                                 TEXT,
    include_in_total                     INTEGER  DEFAULT 1,
    created_at                           DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_id)
        REFERENCES account (account_id)
        ON DELETE CASCADE,
    FOREIGN KEY (card_id)
        REFERENCES card (card_id)
        ON DELETE SET NULL,
    FOREIGN KEY (category_id)
        REFERENCES category (category_id)
        ON DELETE SET NULL,
    FOREIGN KEY (currency_transaction_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_account_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_base_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 9. Transfer Table
-- ==================================================

CREATE TABLE transfer
(
    transfer_id             INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id                 INTEGER  NOT NULL,
    account_from_id         INTEGER  NOT NULL,
    account_to_id           INTEGER  NOT NULL,
    amount_from_original    REAL     NOT NULL,
    currency_from_id        INTEGER  NOT NULL,
    amount_to_original      REAL     NOT NULL,
    currency_to_id          INTEGER  NOT NULL,
    amount_base             REAL     NOT NULL,
    currency_base_id        INTEGER  NOT NULL,
    exchange_rate_from_base REAL     NOT NULL,
    exchange_rate_to_base   REAL     NOT NULL,
    transaction_date        DATETIME NOT NULL,
    note                    TEXT,
    is_marked               TEXT CHECK (is_marked IN ('None', 'Expense', 'Income')) DEFAULT 'None',
    category_id             INTEGER,
    created_at              DATETIME                                                DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_from_id)
        REFERENCES account (account_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_to_id)
        REFERENCES account (account_id)
        ON DELETE CASCADE,
    FOREIGN KEY (category_id)
        REFERENCES category (category_id)
        ON DELETE SET NULL,
    FOREIGN KEY (currency_from_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_to_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_base_id)
        REFERENCES currency (currency_id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 10. Tag Table
-- ==================================================

CREATE TABLE tag
(
    tag_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    name        TEXT    NOT NULL,
    description TEXT,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 11. Tag Assignment Table
-- ==================================================

CREATE TABLE tag_assignment
(
    tag_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id           INTEGER                                                 NOT NULL,
    tag_id            INTEGER                                                 NOT NULL,
    record_type       TEXT CHECK (record_type IN ('Transaction', 'Transfer')) NOT NULL,
    record_id         INTEGER                                                 NOT NULL,
    assigned_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (tag_id)
        REFERENCES tag (tag_id)
        ON DELETE CASCADE
);

-- Note: Referential integrity on record_id cannot be enforced via foreign keys in SQLite due to polymorphic associations. Handle this in application logic.

-- ==================================================
-- 12. Attachment Table
-- ==================================================

CREATE TABLE attachment
(
    attachment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER                                                 NOT NULL,
    record_type   TEXT CHECK (record_type IN ('Transaction', 'Transfer')) NOT NULL,
    record_id     INTEGER                                                 NOT NULL,
    file_name     TEXT                                                    NOT NULL,
    file_type     TEXT                                                    NOT NULL,
    file_data     BLOB                                                    NOT NULL,
    uploaded_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES 'user' (user_id)
        ON DELETE CASCADE
);

-- Note: As with tag_assignment, enforce integrity of record_id in application logic.

-- ==================================================
-- 13. Indexes
-- ==================================================

-- SQLite automatically creates indexes for primary keys and unique constraints.

-- Additional Indexes:

-- user Table Indexes
-- No additional indexes needed as primary key and unique constraints are indexed.

-- currency Table Indexes
CREATE INDEX idx_currency_user_id ON currency (user_id);

-- account_group Table Indexes
CREATE INDEX idx_account_group_user_id ON account_group (user_id);

-- account Table Indexes
CREATE INDEX idx_account_user_id ON account (user_id);
CREATE INDEX idx_account_currency_id ON account (currency_id);

-- transaction Table Indexes
CREATE INDEX idx_transaction_user_id ON 'transaction' (user_id);
CREATE INDEX idx_transaction_account_id ON 'transaction' (account_id);
CREATE INDEX idx_transaction_date ON 'transaction' (transaction_date);
CREATE INDEX idx_transaction_currency_ids ON 'transaction' (currency_transaction_id, currency_account_id, currency_base_id);

-- transfer Table Indexes
CREATE INDEX idx_transfer_user_id ON transfer (user_id);
CREATE INDEX idx_transfer_account_ids ON transfer (account_from_id, account_to_id);
CREATE INDEX idx_transfer_date ON transfer (transaction_date);
CREATE INDEX idx_transfer_currency_ids ON transfer (currency_from_id, currency_to_id, currency_base_id);

-- category Table Indexes
CREATE INDEX idx_category_user_id ON category (user_id);

-- tag Table Indexes
CREATE INDEX idx_tag_user_id ON tag (user_id);

-- tag_assignment Table Indexes
CREATE INDEX idx_tag_assignment_user_id ON tag_assignment (user_id);
CREATE INDEX idx_tag_assignment_tag_id ON tag_assignment (tag_id);
CREATE INDEX idx_tag_assignment_record ON tag_assignment (record_type, record_id);

-- attachment Table Indexes
CREATE INDEX idx_attachment_user_id ON attachment (user_id);
CREATE INDEX idx_attachment_record ON attachment (record_type, record_id);

-- ==================================================
-- Enabling Foreign Key Constraints in SQLite
-- ==================================================

-- Note: In SQLite, foreign key constraints are disabled by default.
-- You must enable them explicitly for each database connection.

-- To enable foreign key constraints, execute:

PRAGMA foreign_keys = ON;

-- Ensure this pragma is set in your application code after establishing a database connection.

-- ==================================================
