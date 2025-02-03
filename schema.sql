-- Database Schema for Personal Finance Tracking App
-- PostgreSQL SQL Script

-- ==================================================
-- 1. User Table
-- ==================================================

CREATE TABLE "user"
(
    user_id          SERIAL PRIMARY KEY,
    username         VARCHAR(255) UNIQUE NOT NULL,
    email            VARCHAR(255) UNIQUE NOT NULL,
    password_hash    VARCHAR(255)        NOT NULL,
    base_currency_id INTEGER             NOT NULL,
    created_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_user_base_currency
        FOREIGN KEY (base_currency_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT
);

-- ==================================================
-- 2. Currency Table
-- ==================================================

CREATE TABLE currency
(
    currency_id   SERIAL PRIMARY KEY,
    user_id       INTEGER           NOT NULL,
    name          VARCHAR(255)      NOT NULL,
    iso_code      VARCHAR(3) UNIQUE NOT NULL,
    symbol        VARCHAR(10),
    exchange_rate NUMERIC(18, 8)    NOT NULL,
    updated_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    display_order INTEGER,
    CONSTRAINT fk_currency_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE
);

-- ==================================================
-- 3. Account Group Table
-- ==================================================

CREATE TABLE account_group
(
    account_group_id SERIAL PRIMARY KEY,
    user_id          INTEGER      NOT NULL,
    name             VARCHAR(255) NOT NULL,
    description      TEXT,
    display_order    INTEGER,
    CONSTRAINT fk_account_group_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE
);

-- ==================================================
-- 4. Bank Table
-- ==================================================

CREATE TABLE bank
(
    bank_id       SERIAL PRIMARY KEY,
    user_id       INTEGER      NOT NULL,
    name          VARCHAR(255) NOT NULL,
    description   TEXT,
    is_active     BOOLEAN   DEFAULT TRUE,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    closed_at     TIMESTAMP,
    display_order INTEGER,
    CONSTRAINT fk_bank_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE
);

-- ==================================================
-- 5. Account Table (Adjusted)
-- ==================================================

CREATE TABLE account
(
    account_id       SERIAL PRIMARY KEY,
    user_id          INTEGER      NOT NULL,
    account_group_id INTEGER      NOT NULL,
    bank_id          INTEGER,
    name             VARCHAR(255) NOT NULL,
    current_balance  NUMERIC(18, 2) DEFAULT 0.00,
    description      TEXT,
    currency_id      INTEGER      NOT NULL,
    include_in_total BOOLEAN        DEFAULT TRUE,
    is_active        BOOLEAN        DEFAULT TRUE,
    is_visible       BOOLEAN        DEFAULT TRUE,
    created_at       TIMESTAMP      DEFAULT CURRENT_TIMESTAMP,
    closed_at        TIMESTAMP,
    display_order    INTEGER,
    CONSTRAINT fk_account_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_account_account_group
        FOREIGN KEY (account_group_id)
            REFERENCES account_group (account_group_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT,
    CONSTRAINT fk_account_bank
        FOREIGN KEY (bank_id)
            REFERENCES bank (bank_id)
            ON UPDATE CASCADE
            ON DELETE SET NULL,
    CONSTRAINT fk_account_currency
        FOREIGN KEY (currency_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT
);

-- ==================================================
-- 6. Card Table
-- ==================================================

CREATE TABLE card
(
    card_id       SERIAL PRIMARY KEY,
    user_id       INTEGER      NOT NULL,
    name          VARCHAR(255) NOT NULL,
    card_number   VARCHAR(20) UNIQUE,
    account_id    INTEGER      NOT NULL,
    description   TEXT,
    is_active     BOOLEAN   DEFAULT TRUE,
    created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    closed_at     TIMESTAMP,
    display_order INTEGER,
    CONSTRAINT fk_card_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_card_account
        FOREIGN KEY (account_id)
            REFERENCES account (account_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE
);

-- ==================================================
-- 7. Category Table
-- ==================================================

CREATE TABLE category
(
    category_id        SERIAL PRIMARY KEY,
    user_id            INTEGER                                                   NOT NULL,
    name               VARCHAR(255)                                              NOT NULL,
    description        TEXT,
    category_type      VARCHAR(7) CHECK (category_type IN ('Income', 'Expense')) NOT NULL,
    parent_category_id INTEGER,
    CONSTRAINT fk_category_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_category_parent
        FOREIGN KEY (parent_category_id)
            REFERENCES category (category_id)
            ON UPDATE CASCADE
            ON DELETE SET NULL
);

-- ==================================================
-- 8. Transaction Table (Adjusted)
-- ==================================================

CREATE TABLE transaction
(
    transaction_id                       SERIAL PRIMARY KEY,
    user_id                              INTEGER                                                      NOT NULL,
    transaction_type                     VARCHAR(7) CHECK (transaction_type IN ('Income', 'Expense')) NOT NULL,
    account_id                           INTEGER                                                      NOT NULL,
    card_id                              INTEGER,
    category_id                          INTEGER                                                      NOT NULL,
    amount_transaction_currency          NUMERIC(18, 2)                                               NOT NULL,
    currency_transaction_id              INTEGER                                                      NOT NULL,
    amount_account_currency              NUMERIC(18, 2)                                               NOT NULL,
    currency_account_id                  INTEGER                                                      NOT NULL,
    amount_base_currency                 NUMERIC(18, 2)                                               NOT NULL,
    currency_base_id                     INTEGER                                                      NOT NULL,
    exchange_rate_transaction_to_account NUMERIC(18, 8)                                               NOT NULL,
    exchange_rate_account_to_base        NUMERIC(18, 8)                                               NOT NULL,
    transaction_date                     TIMESTAMP                                                    NOT NULL,
    note                                 TEXT,
    include_in_total                     BOOLEAN   DEFAULT TRUE,
    created_at                           TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_transaction_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_transaction_account
        FOREIGN KEY (account_id)
            REFERENCES account (account_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_transaction_card
        FOREIGN KEY (card_id)
            REFERENCES card (card_id)
            ON UPDATE CASCADE
            ON DELETE SET NULL,
    CONSTRAINT fk_transaction_category
        FOREIGN KEY (category_id)
            REFERENCES category (category_id)
            ON UPDATE CASCADE
            ON DELETE SET NULL,
    CONSTRAINT fk_transaction_currency_transaction
        FOREIGN KEY (currency_transaction_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT,
    CONSTRAINT fk_transaction_currency_account
        FOREIGN KEY (currency_account_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT,
    CONSTRAINT fk_transaction_currency_base
        FOREIGN KEY (currency_base_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT
);

-- ==================================================
-- 9. Transfer Table (Adjusted)
-- ==================================================

CREATE TABLE transfer
(
    transfer_id             SERIAL PRIMARY KEY,
    user_id                 INTEGER        NOT NULL,
    account_from_id         INTEGER        NOT NULL,
    account_to_id           INTEGER        NOT NULL,
    amount_from_original    NUMERIC(18, 2) NOT NULL,
    currency_from_id        INTEGER        NOT NULL,
    amount_to_original      NUMERIC(18, 2) NOT NULL,
    currency_to_id          INTEGER        NOT NULL,
    amount_base             NUMERIC(18, 2) NOT NULL,
    currency_base_id        INTEGER        NOT NULL,
    exchange_rate_from_base NUMERIC(18, 8) NOT NULL,
    exchange_rate_to_base   NUMERIC(18, 8) NOT NULL,
    transaction_date        TIMESTAMP      NOT NULL,
    note                    TEXT,
    is_marked               VARCHAR(7) CHECK (is_marked IN ('None', 'Expense', 'Income')) DEFAULT 'None',
    category_id             INTEGER,
    created_at              TIMESTAMP                                                     DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_transfer_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_transfer_account_from
        FOREIGN KEY (account_from_id)
            REFERENCES account (account_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_transfer_account_to
        FOREIGN KEY (account_to_id)
            REFERENCES account (account_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_transfer_category
        FOREIGN KEY (category_id)
            REFERENCES category (category_id)
            ON UPDATE CASCADE
            ON DELETE SET NULL,
    CONSTRAINT fk_transfer_currency_from
        FOREIGN KEY (currency_from_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT,
    CONSTRAINT fk_transfer_currency_to
        FOREIGN KEY (currency_to_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT,
    CONSTRAINT fk_transfer_currency_base
        FOREIGN KEY (currency_base_id)
            REFERENCES currency (currency_id)
            ON UPDATE CASCADE
            ON DELETE RESTRICT
);

-- ==================================================
-- 10. Tag Table
-- ==================================================

CREATE TABLE tag
(
    tag_id      SERIAL PRIMARY KEY,
    user_id     INTEGER      NOT NULL,
    name        VARCHAR(255) NOT NULL,
    description TEXT,
    CONSTRAINT fk_tag_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE
);

-- ==================================================
-- 11. Tag Assignment Table
-- ==================================================

CREATE TABLE tag_assignment
(
    tag_assignment_id SERIAL PRIMARY KEY,
    user_id           INTEGER                                                        NOT NULL,
    tag_id            INTEGER                                                        NOT NULL,
    record_type       VARCHAR(11) CHECK (record_type IN ('Transaction', 'Transfer')) NOT NULL,
    record_id         INTEGER                                                        NOT NULL,
    assigned_at       TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_tag_assignment_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE,
    CONSTRAINT fk_tag_assignment_tag
        FOREIGN KEY (tag_id)
            REFERENCES tag (tag_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE
);

-- Note: For record_id in tag_assignment, since it can refer to either transaction or transfer, you might need to handle referential integrity at the application level.

-- ==================================================
-- 12. Attachment Table
-- ==================================================

CREATE TABLE attachment
(
    attachment_id SERIAL PRIMARY KEY,
    user_id       INTEGER                                                        NOT NULL,
    record_type   VARCHAR(11) CHECK (record_type IN ('Transaction', 'Transfer')) NOT NULL,
    record_id     INTEGER                                                        NOT NULL,
    file_name     VARCHAR(255)                                                   NOT NULL,
    file_type     VARCHAR(50)                                                    NOT NULL,
    file_data     BYTEA                                                          NOT NULL,
    uploaded_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_attachment_user
        FOREIGN KEY (user_id)
            REFERENCES "user" (user_id)
            ON UPDATE CASCADE
            ON DELETE CASCADE
);

-- Note: For record_id in attachment, since it can refer to either transaction or transfer, you might need to handle referential integrity at the application level.

-- ==================================================
-- 13. Indexes
-- ==================================================

-- account_group Table Indexes
CREATE INDEX idx_account_group_user_id ON account_group (user_id);

-- account Table Indexes
CREATE INDEX idx_account_user_id ON account (user_id);
CREATE INDEX idx_account_currency_id ON account (currency_id);

-- transaction Table Indexes
CREATE INDEX idx_transaction_user_id ON transaction (user_id);
CREATE INDEX idx_transaction_account_id ON transaction (account_id);
CREATE INDEX idx_transaction_date ON transaction (transaction_date);
CREATE INDEX idx_transaction_currency_ids ON transaction (currency_transaction_id, currency_account_id, currency_base_id);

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