# Database Schema for Personal Finance Tracking App

This document outlines the final database schema for a personal finance tracking application. The schema is designed to
handle multiple currencies, transactions, transfers, and includes features such as tags and attachments for
comprehensive financial management.

---

## Table of Contents

1. [Account Group](#1-account-group)
2. [Bank](#2-bank)
3. [Currency](#3-currency)
4. [Account](#4-account)
5. [Card](#5-card)
6. [Category](#6-category)
7. [Transaction](#7-transaction)
8. [Transfer](#8-transfer)
9. [Tag](#9-tag)
10. [Tag Assignment](#10-tag-assignment)
11. [Attachment](#11-attachment)
12. [User Settings](#12-user-settings)

---

## 1. account_group

Stores groups to organize accounts.

| Field            | Type           | Attributes                  | Comments                    |
|------------------|----------------|-----------------------------|-----------------------------|
| account_group_id | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                             |
| user_id          | `INT`          | NOT NULL	                   | Foreign Key to user.user_id |
| name             | `VARCHAR(255)` | NOT NULL                    |                             |
| description      | `TEXT`         |                             |                             |
| display_order    | `INT`          |                             |                             |

---

## 2. bank

Stores information about banks.

| Field         | Type           | Attributes                  | Comments                                         |
|---------------|----------------|-----------------------------|--------------------------------------------------|
| bank_id       | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                                                  |
| user_id       | `INT`          | NOT NULL	                   | Foreign Key to user.user_id                      |
| name          | `VARCHAR(255)` | NOT NULL                    |                                                  |
| description   | `TEXT`         |                             |                                                  |
| is_active     | `BOOLEAN`      | DEFAULT TRUE                | Indicates if the bank superaccount is active.    |
| created_at    | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP   |                                                  |
| closed_at     | `DATETIME`     | NULL                        | Date when the bank superaccount was deactivated. |
| display_order | `INT`          |                             |                                                  |

---

## 3. currency

Manages currencies and their exchange rates relative to the base currency.

| Field         | Type            | Attributes                  | Comments                            |
|---------------|-----------------|-----------------------------|-------------------------------------|
| currency_id   | `INT`           | PRIMARY KEY, AUTO_INCREMENT |                                     |
| user_id       | `INT`           | NOT NULL	                   | Foreign Key to user.user_id         |
| name          | `VARCHAR(255)`  | NOT NULL                    | e.g., 'US Dollar'                   |
| iso_code      | `VARCHAR(3)`    | NOT NULL                    | Standard currency code, e.g., 'USD' |
| exchange_rate | `DECIMAL(18,8)` | NOT NULL                    | Rate relative to base currency      |
| updated_at    | `DATETIME`      | DEFAULT CURRENT_TIMESTAMP   |                                     |
| display_order | `INT`           |                             |                                     |

---

## 4. account

Stores user accounts linked to banks and account groups.

| Field            | Type            | Attributes                  | Comments                                                       |
|------------------|-----------------|-----------------------------|----------------------------------------------------------------|
| account_id       | `INT`           | PRIMARY KEY, AUTO_INCREMENT |                                                                |
| user_id          | `INT`           | NOT NULL	                   | Foreign Key to user.user_id                                    |
| account_group_id | `INT`           | NOT NULL                    | Foreign Key to `account_group.account_group_id`                |
| bank_id          | `INT`           | NULL                        | Foreign Key to `bank.bank_id` (nullable for non-bank accounts) |
| name             | `VARCHAR(255)`  | NOT NULL                    |                                                                |
| current_balance  | `DECIMAL(18,2)` | DEFAULT 0.00                |                                                                |
| description      | `TEXT`          |                             |                                                                |
| currency_id      | `INT`           | NOT NULL                    | Foreign Key to `currency.currency_id`                          |
| include_in_total | `BOOLEAN`       | DEFAULT TRUE                | Include in total balance calculations                          |
| is_active        | `BOOLEAN`       | DEFAULT TRUE                |                                                                |
| is_visible       | `BOOLEAN`       | DEFAULT TRUE                | Visibility when adding new transactions                        |
| created_at       | `DATETIME`      | DEFAULT CURRENT_TIMESTAMP   |                                                                |
| closed_at        | `DATETIME`      | NULL                        |                                                                |
| display_order    | `INT`           |                             |                                                                |

---

## 5. card

Manages cards associated with accounts.

| Field         | Type           | Attributes                  | Comments                            |
|---------------|----------------|-----------------------------|-------------------------------------|
| card_id       | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                                     |
| user_id       | `INT`          | NOT NULL	                   | Foreign Key to user.user_id         |
| name          | `VARCHAR(255)` | NOT NULL                    |                                     |
| card_number   | `VARCHAR(20)`  | UNIQUE                      | Mask sensitive parts if displayed   |
| account_id    | `INT`          | NOT NULL                    | Foreign Key to `account.account_id` |
| description   | `TEXT`         |                             |                                     |
| is_active     | `BOOLEAN`      | DEFAULT TRUE                |                                     |
| created_at    | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP   |                                     |
| closed_at     | `DATETIME`     | NULL                        |                                     |
| display_order | `INT`          |                             |                                     |

---

## 6. category

Categorizes transactions and transfers.

| Field              | Type                       | Attributes                  | Comments                                                |
|--------------------|----------------------------|-----------------------------|---------------------------------------------------------|
| category_id        | `INT`                      | PRIMARY KEY, AUTO_INCREMENT |                                                         |
| user_id            | `INT`                      | NOT NULL	                   | Foreign Key to user.user_id                             |
| name               | `VARCHAR(255)`             | NOT NULL                    |                                                         |
| description        | `TEXT`                     |                             |                                                         |
| category_type      | `ENUM('Income','Expense')` | NOT NULL                    |                                                         |
| parent_category_id | `INT`                      | NULL                        | Foreign Key to `category.category_id` for subcategories |

---

## 7. transaction

Records income and expense transactions.

| Field                                | Type                       | Attributes                  | Comments                                           |
|--------------------------------------|----------------------------|-----------------------------|----------------------------------------------------|
| transaction_id                       | `INT`                      | PRIMARY KEY, AUTO_INCREMENT |                                                    |
| user_id                              | `INT`                      | NOT NULL	                   | Foreign Key to user.user_id                        |
| transaction_type                     | `ENUM('Income','Expense')` | NOT NULL                    |                                                    |
| account_id                           | `INT`                      | NOT NULL                    | Foreign Key to `account.account_id`                |
| card_id                              | `INT`                      | NULL                        | Foreign Key to `card.card_id` (nullable)           |
| category_id                          | `INT`                      | NOT NULL                    | Foreign Key to `category.category_id`              |
| amount_transaction_currency          | `DECIMAL(18,2)`            | NOT NULL                    | Amount in transaction currency                     |
| currency_transaction_id              | `INT`                      | NOT NULL                    | Currency ID of transaction currency                |
| amount_account_currency              | `DECIMAL(18,2)`            | NOT NULL                    | Amount in account currency                         |
| currency_account_id                  | `INT`                      | NOT NULL                    | Currency ID of account currency                    |
| amount_base_currency                 | `DECIMAL(18,2)`            | NOT NULL                    | Amount in base currency                            |
| currency_base_id                     | `INT`                      | NOT NULL                    | User's base currency (user.base_currency_id)       |
| exchange_rate_transaction_to_account | `DECIMAL(18,8)`            | NOT NULL                    | Exchange rate from transaction to account currency |
| exchange_rate_account_to_base        | `DECIMAL(18,8)`            | NOT NULL                    | Exchange rate from account to base currency        |
| transaction_date                     | `DATETIME`                 | NOT NULL                    |                                                    |
| note                                 | `TEXT`                     |                             |                                                    |
| include_in_total                     | `BOOLEAN`                  | DEFAULT TRUE                |                                                    |
| created_at                           | `DATETIME`                 | DEFAULT CURRENT_TIMESTAMP   |                                                    |

---

## 8. transfer

Handles fund transfers between accounts, with optional marking as income or expense.

| Field                   | Type                              | Attributes                  | Comments                                              |
|-------------------------|-----------------------------------|-----------------------------|-------------------------------------------------------|
| transfer_id             | `INT`                             | PRIMARY KEY, AUTO_INCREMENT |                                                       |
| user_id                 | `INT`                             | NOT NULL	                   | Foreign Key to user.user_id                           |
| account_from_id         | `INT`                             | NOT NULL                    | Foreign Key to `account.account_id`                   |
| account_to_id           | `INT`                             | NOT NULL                    | Foreign Key to `account.account_id`                   |
| amount_from_original    | `DECIMAL(18,2)`                   | NOT NULL                    | Debited amount in source account's currency           |
| currency_from_id        | `INT`                             | NOT NULL                    | Foreign Key to `currency.currency_id`                 |
| amount_to_original      | `DECIMAL(18,2)`                   | NOT NULL                    | Credited amount in destination account's currency     |
| currency_to_id          | `INT`                             | NOT NULL                    | Foreign Key to `currency.currency_id`                 |
| amount_base             | `DECIMAL(18,2)`                   | NOT NULL                    | Amount converted to base currency                     |
| currency_base_id        | `INT`                             | NOT NULL                    | Foreign Key to `currency.currency_id` (base currency) |
| exchange_rate_from_base | `DECIMAL(18,8)`                   | NOT NULL                    | Rate from `currency_from_id` to base currency         |
| exchange_rate_to_base   | `DECIMAL(18,8)`                   | NOT NULL                    | Rate from `currency_to_id` to base currency           |
| transaction_date        | `DATETIME`                        | NOT NULL                    |                                                       |
| note                    | `TEXT`                            |                             |                                                       |
| is_marked               | `ENUM('None','Expense','Income')` | DEFAULT 'None'              |                                                       |
| category_id             | `INT`                             | NULL                        | Foreign Key to `category.category_id` if marked       |
| created_at              | `DATETIME`                        | DEFAULT CURRENT_TIMESTAMP   |                                                       |

---

## 9. tag

Defines tags for labeling transactions and transfers.

| Field       | Type           | Attributes                  | Comments                    |
|-------------|----------------|-----------------------------|-----------------------------|
| tag_id      | `INT`          | PRIMARY KEY, AUTO_INCREMENT |                             |
| user_id     | `INT`          | NOT NULL	                   | Foreign Key to user.user_id |
| name        | `VARCHAR(255)` | NOT NULL                    |                             |
| description | `TEXT`         |                             |                             |

---

## 10. tag_assignment

Associates tags with transactions and transfers.

| Field             | Type                             | Attributes                  | Comments                                                            |
|-------------------|----------------------------------|-----------------------------|---------------------------------------------------------------------|
| tag_assignment_id | `INT`                            | PRIMARY KEY, AUTO_INCREMENT |                                                                     |
| user_id           | `INT`                            | NOT NULL	                   | Foreign Key to user.user_id                                         |
| tag_id            | `INT`                            | NOT NULL                    | Foreign Key to `tag.tag_id`                                         |
| record_type       | `ENUM('Transaction','Transfer')` | NOT NULL                    |                                                                     |
| record_id         | `INT`                            | NOT NULL                    | References `transaction_id` or `transfer_id` based on `record_type` |
| assigned_at       | `DATETIME`                       | DEFAULT CURRENT_TIMESTAMP   |                                                                     |

---

## 11. attachment

Stores attachments linked to transactions and transfers.

| Field         | Type                             | Attributes                  | Comments                                                            |
|---------------|----------------------------------|-----------------------------|---------------------------------------------------------------------|
| attachment_id | `INT`                            | PRIMARY KEY, AUTO_INCREMENT |                                                                     |
| user_id       | `INT`                            | NOT NULL	                   | Foreign Key to user.user_id                                         |
| record_type   | `ENUM('Transaction','Transfer')` | NOT NULL                    |                                                                     |
| record_id     | `INT`                            | NOT NULL                    | References `transaction_id` or `transfer_id` based on `record_type` |
| file_name     | `VARCHAR(255)`                   | NOT NULL                    |                                                                     |
| file_type     | `VARCHAR(50)`                    | NOT NULL                    | MIME type                                                           |
| file_data     | `BLOB`                           | NOT NULL                    | Binary data of the file                                             |
| uploaded_at   | `DATETIME`                       | DEFAULT CURRENT_TIMESTAMP   |                                                                     |

---

## 12. user

Stores user preferences and login credentials.

| Field            | Type           | Attributes                                            | Comments                               |
|------------------|----------------|-------------------------------------------------------|----------------------------------------|
| user_id          | `INT`          | PRIMARY KEY, AUTO_INCREMENT	                          |                                        |
| username         | `VARCHAR(255)` | UNIQUE, NOT NULL                                      |                                        |
| email            | `VARCHAR(255)` | UNIQUE, NOT NULL                                      |                                        |
| password_hash    | `VARCHAR(255)` | NOT NULL                                              | Hashed password (use bcrypt or Argon2) |
| base_currency_id | `INT`          | NOT NULL                                              | Foreign Key to `currency.currency_id`  |
| created_at       | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP                             |                                        |
| updated_at       | `DATETIME`     | DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP |                                        |

---
