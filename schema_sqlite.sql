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
    base_currency_id INTEGER,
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
    user_id       INTEGER NOT NULL,
    name          TEXT    NOT NULL,
    iso_code      TEXT    NOT NULL,
    symbol        TEXT,
    exchange_rate REAL    NOT NULL DEFAULT 1.0,
    updated_at    DATETIME         DEFAULT CURRENT_TIMESTAMP,
    display_order INTEGER,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE
);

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
    card_number   TEXT,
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
    created_at              DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id)
        REFERENCES users (user_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_from_id)
        REFERENCES accounts (account_id)
        ON DELETE CASCADE,
    FOREIGN KEY (account_to_id)
        REFERENCES accounts (account_id)
        ON DELETE CASCADE,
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

-- Note: Referential integrity on record_id cannot be enforced via foreign keys due to polymorphic associations. It has to be handled in application logic.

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
CREATE UNIQUE INDEX idx_currencies_user_iso_code ON currencies (user_id, iso_code);

-- account_groups Table Indexes
CREATE INDEX idx_account_groups_user_id ON account_groups (user_id);

-- accounts Table Indexes
CREATE INDEX idx_accounts_user_id ON accounts (user_id);
CREATE INDEX idx_accounts_currency_id ON accounts (currency_id);

-- cards Table Indexes
CREATE UNIQUE INDEX idx_cards_user_card ON cards (user_id, card_number);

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
CREATE UNIQUE INDEX idx_tags_user_name ON tags (user_id, name);

-- tag_assignments Table Indexes
CREATE INDEX idx_tag_assignments_user_id ON tag_assignments (user_id);
CREATE INDEX idx_tag_assignments_tag_id ON tag_assignments (tag_id);
CREATE INDEX idx_tag_assignments_record ON tag_assignments (record_type, record_id);

-- attachments Table Indexes
CREATE INDEX idx_attachments_user_id ON attachments (user_id);
CREATE INDEX idx_attachments_record ON attachments (record_type, record_id);

-- ==================================================
-- 14. Triggers
-- ==================================================

-- Validate Category Type in Transactions
CREATE TRIGGER validate_category_type
    BEFORE INSERT
    ON transactions
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Category type mismatch')
    WHERE (SELECT category_type FROM categories WHERE category_id = NEW.category_id) != NEW.transaction_type;
END;

CREATE TRIGGER validate_transaction_user
    BEFORE INSERT
    ON transactions
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'User mismatch')
    WHERE (SELECT user_id FROM accounts WHERE account_id = NEW.account_id) != NEW.user_id;
END;

CREATE TRIGGER validate_transaction_category_user
    BEFORE INSERT
    ON transactions
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Category user mismatch')
    WHERE (SELECT user_id FROM categories WHERE category_id = NEW.category_id) != NEW.user_id;
END;

CREATE TRIGGER validate_card_account_user
    BEFORE INSERT
    ON cards
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Account does not belong to user')
    WHERE (SELECT user_id FROM accounts WHERE account_id = NEW.account_id) != NEW.user_id;
END;

-- Ensure account currency matches user
CREATE TRIGGER validate_account_currency_user
    BEFORE INSERT
    ON accounts
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Currency does not belong to user')
    WHERE (SELECT user_id FROM currencies WHERE currency_id = NEW.currency_id) != NEW.user_id;
END;

-- Ensure user's base currency belongs to them
CREATE TRIGGER validate_user_base_currency
    BEFORE UPDATE
    ON users
    FOR EACH ROW
    WHEN NEW.base_currency_id IS NOT NULL
BEGIN
    SELECT RAISE(ABORT, 'Base currency does not belong to user')
    WHERE (SELECT user_id FROM currencies WHERE currency_id = NEW.base_currency_id) != NEW.user_id;
END;

-- Ensure transaction currencies belong to user
CREATE TRIGGER validate_transaction_currencies_user
    BEFORE INSERT
    ON transactions
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Currency user mismatch')
    WHERE (SELECT user_id FROM currencies WHERE currency_id = NEW.currency_transaction_id) != NEW.user_id
       OR (SELECT user_id FROM currencies WHERE currency_id = NEW.currency_account_id) != NEW.user_id
       OR (SELECT user_id FROM currencies WHERE currency_id = NEW.currency_base_id) != NEW.user_id;
END;

CREATE TRIGGER validate_transaction_category_user
    BEFORE INSERT
    ON transactions
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Category user mismatch')
    WHERE (SELECT user_id FROM categories WHERE category_id = NEW.category_id) != NEW.user_id;
END;

CREATE TRIGGER validate_card_account_user
    BEFORE INSERT
    ON cards
    FOR EACH ROW
BEGIN
    SELECT RAISE(ABORT, 'Account does not belong to user')
    WHERE (SELECT user_id FROM accounts WHERE account_id = NEW.account_id) != NEW.user_id;
END;

-- ==================================================
-- 15. Design Notes [IMPORTANT]
-- ==================================================
-- - Shared currencies are not a feature.
-- - User should not be able to change base currency to another when user has any transactions or transfers. It would require a lot of recalculation. The user should be able to edit name or symbol.
-- - Storing files as BLOBs is OK. The application is not expected to be used by many users.
-- - Different currency transactions and transfers are rare. There is no need to store historical rates in another table.
-- - I want to keep amounts and exchange rates in transfer / transaction tables. Calculating amounts on the fly may lead to round off errors.
-- - App uses SQLite as database.
-- - It might be useful to let the user pick base currency from dropdown list during registration. This way user's currency will be created and assigned accordingly. It's exchange rate will be set to 1.
-- - During registration:
--   1. Create the user with base_currency_id = NULL.
--   2. Insert the user’s base currency (with user_id set).
--   3. Update the user’s base_currency_id to the new currency’s ID.
-- - cards.card_number will be encrypted using application-level encryption before storage.
-- - The user should be able to use the same tag in transactions and transfers.
-- ==================================================
-- 16. Additional Notes
-- ==================================================
-- - Create missing triggers to prevent different id mismatches, think how to handle that considering that app uses sqlite database.
-- - Reconsider Polymorphic Associations (Tags & Attachments). Have Category-Transaction Type Mismatches in mind.

    Consider any design flaws that this schema might have.
    Explain every flaw.
    Provide solutions.
    Show required changes in code.
    Provide proposals how to make it better.
    You can doubt Design Notes if you have good reason.
    Additionally consider thoughts mentioned in Additional Notes.
    Add missing comments in triggers.