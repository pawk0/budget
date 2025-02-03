# Database Schema for Personal Finance Tracking App

This document outlines the database schema for a personal finance tracking application. The schema supports multiple
currencies, transactions, transfers, and includes features like tags and attachments for comprehensive financial
management.

---

## Table of Contents

1. [User](#1-user)
2. [Account Group](#2-account-group)
3. [Bank](#3-bank)
4. [Currency](#4-currency)
5. [Account](#5-account)
6. [Card](#6-card)
7. [Category](#7-category)
8. [Transaction](#8-transaction)
9. [Transfer](#9-transfer)
10. [Tag](#10-tag)
11. [Tag Assignment](#11-tag-assignment)
12. [Attachment](#12-attachment)
13. [Indexes](#13-indexes)

---

## 1. user

Stores user information and preferences.

| Field            | Type           | Attributes                                            | Comments                              |
|------------------|----------------|-------------------------------------------------------|---------------------------------------|
| user_id          | `INT`          | PRIMARY KEY, AUTO_INCREMENT                           |                                       |
| username         | `VARCHAR(255)` | UNIQUE, NOT NULL                                      |                                       |
| email            | `VARCHAR(255)` | UNIQUE, NOT NULL                                      |                                       |
| password_hash    | `VARCHAR(255)` | NOT NULL                                              | Hashed password (bcrypt or Argon2)    |
| base_currency_id | `INT`          | NOT NULL                                              | Foreign Key to `currency.currency_id` |
| created_at       | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP                             |                                       |
| updated_at       | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP |                                       |

---

## 2. account_group

Organizes accounts into groups.

| Field            | Type           | Attributes                  | Comments                      |
|------------------|----------------|-----------------------------|-------------------------------|
| account_group_id | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                               |
| user_id          | `INT`          | NOT NULL                    | Foreign Key to `user.user_id` |
| name             | `VARCHAR(255)` | NOT NULL                    |                               |
| description      | `TEXT`         |                             |                               |
| display_order    | `INT`          |                             |                               |

---

## 3. bank

Stores information about banks.

| Field         | Type           | Attributes                  | Comments                                         |
|---------------|----------------|-----------------------------|--------------------------------------------------|
| bank_id       | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                                                  |
| user_id       | `INT`          | NOT NULL                    | Foreign Key to `user.user_id`                    |
| name          | `VARCHAR(255)` | NOT NULL                    |                                                  |
| description   | `TEXT`         |                             |                                                  |
| is_active     | `BOOLEAN`      | DEFAULT TRUE                | Indicates if the bank superaccount is active.    |
| created_at    | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP   |                                                  |
| closed_at     | `DATETIME`     | NULL                        | Date when the bank superaccount was deactivated. |
| display_order | `INT`          |                             |                                                  |

---

## 4. currency

Manages currencies and their exchange rates relative to the base currency.

| Field         | Type            | Attributes                  | Comments                            |
|---------------|-----------------|-----------------------------|-------------------------------------|
| currency_id   | `INT`           | PRIMARY KEY, AUTO_INCREMENT |                                     |
| user_id       | `INT`           | NOT NULL                    | Foreign Key to `user.user_id`       |
| name          | `VARCHAR(255)`  | NOT NULL                    | e.g., 'US Dollar'                   |
| iso_code      | `VARCHAR(3)`    | NOT NULL, UNIQUE            | Standard currency code, e.g., 'USD' |
| exchange_rate | `DECIMAL(18,8)` | NOT NULL                    | Rate relative to base currency      |
| updated_at    | `DATETIME`      | DEFAULT CURRENT_TIMESTAMP   |                                     |
| display_order | `INT`           |                             |                                     |

---

## 5. account

Stores user accounts linked to banks and account groups.

| Field            | Type            | Attributes                  | Comments                                                       |
|------------------|-----------------|-----------------------------|----------------------------------------------------------------|
| account_id       | `INT`           | PRIMARY KEY, AUTO_INCREMENT |                                                                |
| user_id          | `INT`           | NOT NULL                    | Foreign Key to `user.user_id`                                  |
| account_group_id | `INT`           | NOT NULL                    | Foreign Key to `account_group.account_group_id`                |
| bank_id          | `INT`           | NULL                        | Foreign Key to `bank.bank_id` (nullable for non-bank accounts) |
| name             | `VARCHAR(255)`  | NOT NULL                    |                                                                |
| current_balance  | `DECIMAL(18,2)` | DEFAULT 0.00                |                                                                |
| description      | `TEXT`          |                             |                                                                |
| currency_id      | `INT`           | NOT NULL                    | Foreign Key to `currency.currency_id`                          |
| include_in_total | `BOOLEAN`       | DEFAULT TRUE                | Include in total balance calculations                          |
| is_active        | `BOOLEAN`       | DEFAULT TRUE                |                                                                |
| is_visible       | `BOOLEAN`       | DEFAULT TRUE                | Visibility when adding transactions                            |
| created_at       | `DATETIME`      | DEFAULT CURRENT_TIMESTAMP   |                                                                |
| closed_at        | `DATETIME`      | NULL                        |                                                                |
| display_order    | `INT`           |                             |                                                                |

---

## 6. card

Manages cards associated with accounts.

| Field         | Type           | Attributes                  | Comments                            |
|---------------|----------------|-----------------------------|-------------------------------------|
| card_id       | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                                     |
| user_id       | `INT`          | NOT NULL                    | Foreign Key to `user.user_id`       |
| name          | `VARCHAR(255)` | NOT NULL                    |                                     |
| card_number   | `VARCHAR(20)`  | UNIQUE                      | Mask sensitive parts if displayed   |
| account_id    | `INT`          | NOT NULL                    | Foreign Key to `account.account_id` |
| description   | `TEXT`         |                             |                                     |
| is_active     | `BOOLEAN`      | DEFAULT TRUE                |                                     |
| created_at    | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP   |                                     |
| closed_at     | `DATETIME`     | NULL                        |                                     |
| display_order | `INT`          |                             |                                     |

---

## 7. category

Categorizes transactions and transfers.

| Field              | Type                       | Attributes                  | Comments                                                 |
|--------------------|----------------------------|-----------------------------|----------------------------------------------------------|
| category_id        | `INT`                      | PRIMARY KEY, AUTO_INCREMENT |                                                          |
| user_id            | `INT`                      | NOT NULL                    | Foreign Key to `user.user_id`                            |
| name               | `VARCHAR(255)`             | NOT NULL                    |                                                          |
| description        | `TEXT`                     |                             |                                                          |
| category_type      | `ENUM('Income','Expense')` | NOT NULL                    |                                                          |
| parent_category_id | `INT`                      | NULL                        | Foreign Key to `category.category_id`  for subcategories |

---

## 8. transaction

Records income and expense transactions.

| Field                                | Type                       | Attributes                  | Comments                                                                      |
|--------------------------------------|----------------------------|-----------------------------|-------------------------------------------------------------------------------|
| transaction_id                       | `INT`                      | PRIMARY KEY, AUTO_INCREMENT |                                                                               |
| user_id                              | `INT`                      | NOT NULL                    | Foreign Key to `user.user_id`                                                 |
| transaction_type                     | `ENUM('Income','Expense')` | NOT NULL                    |                                                                               |
| account_id                           | `INT`                      | NOT NULL                    | Foreign Key to `account.account_id`                                           |
| card_id                              | `INT`                      | NULL                        | Foreign Key to `card.card_id`                                                 |
| category_id                          | `INT`                      | NOT NULL                    | Foreign Key to `category.category_id`                                         |
| amount_transaction_currency          | `DECIMAL(18,2)`            | NOT NULL                    | Amount in transaction currency                                                |
| currency_transaction_id              | `INT`                      | NOT NULL                    | **Foreign Key to `currency.currency_id`**                                     |
| amount_account_currency              | `DECIMAL(18,2)`            | NOT NULL                    | Amount in account currency                                                    |
| currency_account_id                  | `INT`                      | NOT NULL                    | **Foreign Key to `currency.currency_id`** (should match account's currency)   |
| amount_base_currency                 | `DECIMAL(18,2)`            | NOT NULL                    | Amount in base currency                                                       |
| currency_base_id                     | `INT`                      | NOT NULL                    | **Foreign Key to `currency.currency_id`** (should match user's base currency) |
| exchange_rate_transaction_to_account | `DECIMAL(18,8)`            | NOT NULL                    | Exchange rate from transaction to account currency                            |
| exchange_rate_account_to_base        | `DECIMAL(18,8)`            | NOT NULL                    | Exchange rate from account to base currency                                   |
| transaction_date                     | `DATETIME`                 | NOT NULL                    |                                                                               |
| note                                 | `TEXT`                     |                             |                                                                               |
| include_in_total                     | `BOOLEAN`                  | DEFAULT TRUE                |                                                                               |
| created_at                           | `DATETIME`                 | DEFAULT CURRENT_TIMESTAMP   |                                                                               |

---

## 9. transfer

Handles fund transfers between accounts, with optional marking as income or expense.

| Field                   | Type                              | Attributes                  | Comments                                                                      |
|-------------------------|-----------------------------------|-----------------------------|-------------------------------------------------------------------------------|
| transfer_id             | `INT`                             | PRIMARY KEY, AUTO_INCREMENT |                                                                               |
| user_id                 | `INT`                             | NOT NULL                    | Foreign Key to `user.user_id`                                                 |
| account_from_id         | `INT`                             | NOT NULL                    | Foreign Key to `account.account_id`                                           |
| account_to_id           | `INT`                             | NOT NULL                    | Foreign Key to `account.account_id`                                           |
| amount_from_original    | `DECIMAL(18,2)`                   | NOT NULL                    | Debited amount in source account's currency                                   |
| currency_from_id        | `INT`                             | NOT NULL                    | **Foreign Key to `currency.currency_id`**                                     |
| amount_to_original      | `DECIMAL(18,2)`                   | NOT NULL                    | Credited amount in destination account's currency                             |
| currency_to_id          | `INT`                             | NOT NULL                    | **Foreign Key to `currency.currency_id`**                                     |
| amount_base             | `DECIMAL(18,2)`                   | NOT NULL                    | Amount converted to base currency                                             |
| currency_base_id        | `INT`                             | NOT NULL                    | **Foreign Key to `currency.currency_id`** (should match user's base currency) |
| exchange_rate_from_base | `DECIMAL(18,8)`                   | NOT NULL                    | Exchange rate from source currency to base currency                           |
| exchange_rate_to_base   | `DECIMAL(18,8)`                   | NOT NULL                    | Exchange rate from destination currency to base currency                      |
| transaction_date        | `DATETIME`                        | NOT NULL                    |                                                                               |
| note                    | `TEXT`                            |                             |                                                                               |
| is_marked               | `ENUM('None','Expense','Income')` | DEFAULT 'None'              | Indicates if the transfer is considered an expense or income                  |
| category_id             | `INT`                             | NULL                        | Foreign Key to `category.category_id` if marked                               |
| created_at              | `DATETIME`                        | DEFAULT CURRENT_TIMESTAMP   |                                                                               |

---

## 10. tag

Defines tags for labeling transactions and transfers.

| Field       | Type           | Attributes                  | Comments                      |
|-------------|----------------|-----------------------------|-------------------------------|
| tag_id      | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                               |
| user_id     | `INT`          | NOT NULL                    | Foreign Key to `user.user_id` |
| name        | `VARCHAR(255)` | NOT NULL                    |                               |
| description | `TEXT`         |                             |                               |

---

## 11. tag_assignment

Associates tags with transactions and transfers.

| Field             | Type                             | Attributes                  | Comments                                                            |
|-------------------|----------------------------------|-----------------------------|---------------------------------------------------------------------|
| tag_assignment_id | `INT`                            | PRIMARY KEY, AUTO_INCREMENT |                                                                     |
| user_id           | `INT`                            | NOT NULL                    | Foreign Key to `user.user_id`                                       |
| tag_id            | `INT`                            | NOT NULL                    | Foreign Key to `tag.tag_id`                                         |
| record_type       | `ENUM('Transaction','Transfer')` | NOT NULL                    |                                                                     |
| record_id         | `INT`                            | NOT NULL                    | References `transaction_id` or `transfer_id` based on `record_type` |
| assigned_at       | `DATETIME`                       | DEFAULT CURRENT_TIMESTAMP   |                                                                     |

---

## 12. attachment

Stores attachments linked to transactions and transfers.

| Field         | Type                             | Attributes                  | Comments                                                            |
|---------------|----------------------------------|-----------------------------|---------------------------------------------------------------------|
| attachment_id | `INT`                            | PRIMARY KEY, AUTO_INCREMENT |                                                                     |
| user_id       | `INT`                            | NOT NULL                    | Foreign Key to `user.user_id`                                       |
| record_type   | `ENUM('Transaction','Transfer')` | NOT NULL                    |                                                                     |
| record_id     | `INT`                            | NOT NULL                    | References `transaction_id` or `transfer_id` based on `record_type` |
| file_name     | `VARCHAR(255)`                   | NOT NULL                    |                                                                     |
| file_type     | `VARCHAR(50)`                    | NOT NULL                    | MIME type                                                           |
| file_data     | `BLOB`                           | NOT NULL                    | Binary data of the file                                             |
| uploaded_at   | `DATETIME`                       | DEFAULT CURRENT_TIMESTAMP   |                                                                     |

---

## 13. Indexes

To improve query performance, the following indexes are recommended:

- **`account` Table**:
    - `PRIMARY KEY (account_id)`
    - `INDEX idx_account_user_id (user_id)`
    - `INDEX idx_account_currency_id (currency_id)`

- **`transaction` Table**:
    - `PRIMARY KEY (transaction_id)`
    - `INDEX idx_transaction_user_id (user_id)`
    - `INDEX idx_transaction_account_id (account_id)`
    - `INDEX idx_transaction_date (transaction_date)`
    - `INDEX idx_transaction_currency_ids (currency_transaction_id, currency_account_id, currency_base_id)`

- **`transfer` Table**:
    - `PRIMARY KEY (transfer_id)`
    - `INDEX idx_transfer_user_id (user_id)`
    - `INDEX idx_transfer_account_ids (account_from_id, account_to_id)`
    - `INDEX idx_transfer_date (transaction_date)`
    - `INDEX idx_transfer_currency_ids (currency_from_id, currency_to_id, currency_base_id)`

- **`category` Table**:
    - `PRIMARY KEY (category_id)`
    - `INDEX idx_category_user_id (user_id)`

- **`tag_assignment` Table**:
    - `PRIMARY KEY (tag_assignment_id)`
    - `INDEX idx_tag_assignment_user_id (user_id)`
    - `INDEX idx_tag_assignment_tag_id (tag_id)`
    - `INDEX idx_tag_assignment_record (record_type, record_id)`

- **`attachment` Table**:
    - `PRIMARY KEY (attachment_id)`
    - `INDEX idx_attachment_user_id (user_id)`
    - `INDEX idx_attachment_record (record_type, record_id)`

---

## **Notes**

- **Foreign Key Relationships**:
    - All currency ID fields in the transaction and transfer tables are now consistently defined as foreign keys to `currency.currency_id`.
    - Ensure that cascading rules are set appropriately (e.g., `ON DELETE CASCADE` or `ON DELETE SET NULL`) based on
      your application's needs.

- **Data Integrity**:
    - The use of foreign keys helps maintain referential integrity between tables.
    - The `currency` table acts as a centralized reference for all currency-related fields.

- **Handling Multiple Currencies**:
    - The inclusion of `currency_id` foreign keys allows for consistent currency management.
    - Exchange rates should be updated regularly, and historical rates are stored within transactions and transfers for
      accuracy.

---