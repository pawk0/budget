-- Database Schema for Personal Finance Tracking App
-- SQLite SQL Script

-- Enabling Foreign Key Constraints in SQLite
PRAGMA foreign_keys = ON;

-- ==================================================
-- 1. Users Table
-- ==================================================

CREATE TABLE users
(
    user_id          INTEGER PRIMARY KEY AUTOINCREMENT,
    username         TEXT UNIQUE NOT NULL,
    email            TEXT UNIQUE NOT NULL,
    password_hash    TEXT        NOT NULL,
    base_currency_id INTEGER     NOT NULL,
    created_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (base_currency_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 2. Currencies Table
-- ==================================================

CREATE TABLE currencies
(
    currency_id   INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER,
    name          TEXT NOT NULL,
    iso_code      TEXT NOT NULL,
    symbol        TEXT,
    exchange_rate REAL NOT NULL DEFAULT 1.0,
    updated_at    DATETIME      DEFAULT CURRENT_TIMESTAMP,
    display_order INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

-- Note:
-- - Shared currencies have `user_id` as NULL.
-- - User-specific currencies have `user_id` referencing `users.user_id`.
-- - There will be only one shared currency it will be set temporarily at users.base_currency_id during user registration.
-- - Perhaps create its copy during registration and set new currency ownership to the user and make it base for the user.

-- ==================================================
-- 3. Account Groups Table
-- ==================================================

CREATE TABLE account_groups
(
    account_group_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id          INTEGER NOT NULL,
    name             TEXT    NOT NULL,
    description      TEXT,
    display_order    INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 4. Banks Table
-- ==================================================

CREATE TABLE banks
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
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 5. Accounts Table
-- ==================================================

CREATE TABLE accounts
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
        REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_group_id)
        REFERENCES account_groups (account_group_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (bank_id)
        REFERENCES banks (bank_id)
        ON DELETE SET NULL,
    FOREIGN KEY (currency_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT
);

-- ==================================================
-- 6. Cards Table
-- ==================================================

CREATE TABLE cards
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
        REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_id)
        REFERENCES accounts (account_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 7. Categories Table
-- ==================================================

CREATE TABLE categories
(
    category_id        INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id            INTEGER                                             NOT NULL,
    name               TEXT                                                NOT NULL,
    description        TEXT,
    category_type      TEXT CHECK (category_type IN ('Income', 'Expense')) NOT NULL,
    parent_category_id INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (parent_category_id)
        REFERENCES categories (category_id)
        ON DELETE SET NULL
);

-- ==================================================
-- 8. Transactions Table
-- ==================================================

CREATE TABLE transactions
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
    include_in_total                     INTEGER  DEFAULT 1                                     NOT NULL,
    created_at                           DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_id)
        REFERENCES accounts (account_id)
        ON DELETE CASCADE,
    FOREIGN KEY (card_id)
        REFERENCES cards (card_id)
        ON DELETE SET NULL,
    FOREIGN KEY (category_id)
        REFERENCES categories (category_id)
        ON DELETE SET NULL,
    FOREIGN KEY (currency_transaction_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_account_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_base_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT
);

-- Note:
-- - Make sure that card's account  match the transaction's account.
-- - Make sure that transactions' user_id  match the account's user_id.
-- -

-- ==================================================
-- 9. Transfers Table
-- ==================================================

CREATE TABLE transfers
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
    transfer_date           DATETIME NOT NULL,
    note                    TEXT,
    is_marked               TEXT CHECK (is_marked IN ('None', 'Expense', 'Income')) DEFAULT 'None',
    category_id             INTEGER,
    created_at              DATETIME                                                DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_from_id)
        REFERENCES accounts (account_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_to_id)
        REFERENCES accounts (account_id)
        ON DELETE CASCADE,
    FOREIGN KEY (category_id)
        REFERENCES categories (category_id)
        ON DELETE SET NULL,
    FOREIGN KEY (currency_from_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_to_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT,
    FOREIGN KEY (currency_base_id)
        REFERENCES currencies (currency_id)
        ON DELETE RESTRICT
);

-- Note:
-- - Make sure that transfers' user_id  match the account's user_id.

-- ==================================================
-- 10. Tags Table
-- ==================================================

CREATE TABLE tags
(
    tag_id      INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id     INTEGER NOT NULL,
    name        TEXT    NOT NULL,
    description TEXT,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

-- ==================================================
-- 11. Tag Assignments Table
-- ==================================================

CREATE TABLE tag_assignments
(
    tag_assignment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id           INTEGER                                                   NOT NULL,
    tag_id            INTEGER                                                   NOT NULL,
    record_type       TEXT CHECK (record_type IN ('Transactions', 'Transfers')) NOT NULL,
    record_id         INTEGER                                                   NOT NULL,
    assigned_at       DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (tag_id)
        REFERENCES tags (tag_id)
        ON DELETE CASCADE
);

-- Note: Referential integrity on record_id cannot be enforced via foreign keys due to polymorphic associations.
-- Handle it in application logic.

-- ==================================================
-- 12. Attachments Table
-- ==================================================

CREATE TABLE attachments
(
    attachment_id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id       INTEGER                                                   NOT NULL,
    record_type   TEXT CHECK (record_type IN ('Transactions', 'Transfers')) NOT NULL,
    record_id     INTEGER                                                   NOT NULL,
    file_name     TEXT                                                      NOT NULL,
    file_type     TEXT                                                      NOT NULL,
    file_data     BLOB                                                      NOT NULL,
    uploaded_at   DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

-- Note: As with tag_assignments, handle 'record_id' integrity in application logic.

-- ==================================================
-- 13. Indexes
-- ==================================================

-- Currencies Table Indexes
CREATE INDEX idx_currencies_user_id ON currencies (user_id);
CREATE UNIQUE INDEX idx_currencies_global_iso_code ON currencies (iso_code) WHERE user_id IS NULL;
CREATE UNIQUE INDEX idx_currencies_user_iso_code ON currencies (user_id, iso_code) WHERE user_id IS NOT NULL;

-- account_groups Table Indexes
CREATE INDEX idx_account_groups_user_id ON account_groups (user_id);

-- accounts Table Indexes
CREATE INDEX idx_accounts_user_id ON accounts (user_id);
CREATE INDEX idx_accounts_currency_id ON accounts (currency_id);

-- transactions Table Indexes
CREATE INDEX idx_transactions_user_id ON transactions (user_id);
CREATE INDEX idx_transactions_account_id ON transactions (account_id);
CREATE INDEX idx_transactions_date ON transactions (transaction_date);
CREATE INDEX idx_transactions_currency_ids ON transactions (currency_transaction_id, currency_account_id, currency_base_id);

-- transfers Table Indexes
CREATE INDEX idx_transfers_user_id ON transfers (user_id);
CREATE INDEX idx_transfers_account_ids ON transfers (account_from_id, account_to_id);
CREATE INDEX idx_transfers_date ON transfers (transfer_date);
CREATE INDEX idx_transfers_currency_ids ON transfers (currency_from_id, currency_to_id, currency_base_id);

-- tags Table Indexes
CREATE INDEX idx_tags_user_id ON tags (user_id);

-- tag_assignments Table Indexes
CREATE INDEX idx_tag_assignments_user_id ON tag_assignments (user_id);
CREATE INDEX idx_tag_assignments_tag_id ON tag_assignments (tag_id);
CREATE INDEX idx_tag_assignments_record ON tag_assignments (record_type, record_id);

-- attachments Table Indexes
CREATE INDEX idx_attachments_user_id ON attachments (user_id);
CREATE INDEX idx_attachments_record ON attachments (record_type, record_id);

-- ==================================================
