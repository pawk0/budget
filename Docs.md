
---

# **Database Schema Documentation**

This documentation provides a detailed overview of the database schema designed for scanning and handling receipts from shops, managing financial transactions, and supporting multi-currency operations. It includes explanations of each table, workflows, and usage scenarios.

---

## **Table of Contents**

1. [Product Management](#1-product-management)
   - [Tables](#tables)
   - [Explanation and Workflows](#explanation-and-workflows)
   - [Usage Scenarios](#usage-scenarios)
2. [Currency Management](#2-currency-management)
   - [Tables](#tables-1)
   - [Explanation and Workflows](#explanation-and-workflows-1)
   - [Usage Scenarios](#usage-scenarios-1)
3. [User and Account Management](#3-user-and-account-management)
   - [Tables](#tables-2)
   - [Explanation and Workflows](#explanation-and-workflows-2)
   - [Usage Scenarios](#usage-scenarios-2)
4. [Financial Transactions](#4-financial-transactions)
   - [Tables](#tables-3)
   - [Explanation and Workflows](#explanation-and-workflows-3)
   - [Usage Scenarios](#usage-scenarios-3)
5. [Expense Tracking and Analysis](#5-expense-tracking-and-analysis)
   - [Tables](#tables-4)
   - [Explanation and Workflows](#explanation-and-workflows-4)
   - [Usage Scenarios](#usage-scenarios-4)
6. [Appendix](#6-appendix)
   - [Full DBML Schema](#full-dbml-schema)

---

## **1. Product Management**

### **Tables**

- `product_categories`
- `products`
- `shops`
- `product_price_history`

### **Explanation and Workflows**

#### **Product Categories (`product_categories`)**

- **Purpose**: Classify products into logical groups for better organization and reporting.
- **Key Fields**:
  - `id`: Primary key.
  - `name`: Unique name of the category.

#### **Products (`products`)**

- **Purpose**: Store unique product information.
- **Key Fields**:
  - `id`: Primary key.
  - `name`: Unique product name.
  - `barcode`: Unique product barcode.
  - `product_category_id`: Foreign key referencing `product_categories`.
  - `unit_quantity`: Quantity per unit (e.g., 1.5).
  - `unit`: Unit of measurement (e.g., kg, l).

#### **Shops (`shops`)**

- **Purpose**: Record shops where products are purchased.
- **Key Fields**:
  - `id`: Primary key.
  - `name`: Unique shop name.

#### **Product Price History (`product_price_history`)**

- **Purpose**: Track historical pricing data for products across different shops.
- **Key Fields**:
  - `id`: Primary key.
  - `product_id`: Foreign key referencing `products`.
  - `shop_id`: Foreign key referencing `shops`.
  - `price`: Price of the product.
  - `quantity`: Quantity purchased.
  - `effective_date`: Date when the price was effective.

### **Usage Scenarios**

#### **Adding a New Product**

1. **Collect Product Details**: Name, barcode, category, unit quantity, unit.
2. **Add Category**: If the category doesn't exist, insert it into `product_categories`.
3. **Insert Product**: Add the product to `products` with the collected details.
4. **Log Initial Price**: Create a record in `product_price_history` with price and shop details.

#### **Updating Product Price**

1. **Identify Product**: Locate the product using `name` or `barcode`.
2. **Add Price Record**: Insert a new entry into `product_price_history` with the new price, shop, and date.

#### **Analyzing Price Trends**

1. **Retrieve Data**: Query `product_price_history` for a specific product.
2. **Analyze**: Examine price changes over time to identify trends.
3. **Make Decisions**: Use insights to optimize purchasing strategies.

---

## **2. Currency Management**

### **Tables**

- `currencies`

### **Explanation and Workflows**

#### **Currencies (`currencies`)**

- **Purpose**: Manage different currencies and their exchange rates relative to the base currency.
- **Key Fields**:
  - `id`: Primary key.
  - `name`: Currency name.
  - `iso_code`: ISO currency code (e.g., USD, EUR).
  - `exchange_rate`: Exchange rate to the base currency.
  - `updated_at`: Timestamp of the last exchange rate update.

### **Usage Scenarios**

#### **Updating Exchange Rates**

1. **Fetch Rates**: Obtain current exchange rates from a reliable source.
2. **Update Records**: Update `exchange_rate` and `updated_at` in `currencies`.
3. **Ensure Accuracy**: Verify that transactions use updated rates moving forward.

#### **Adding a New Currency**

1. **Determine Necessity**: Establish the need for a new currency.
2. **Insert Currency**: Add the new currency to `currencies` with necessary details.

---

## **3. User and Account Management**

### **Tables**

- `users`
- `account_groups`
- `bank_accounts`
- `cards`

### **Explanation and Workflows**

#### **Users (`users`)**

- **Purpose**: Store user authentication details and preferences.
- **Key Fields**:
  - `id`: Primary key.
  - `login`: Unique user login.
  - `password_hash`: Hashed password.
  - `base_currency_id`: Foreign key referencing `currencies`.

#### **Account Groups (`account_groups`)**

- **Purpose**: Organize bank accounts into groups.
- **Key Fields**:
  - `id`: Primary key.
  - `user_id`: Foreign key referencing `users`.
  - `name`: Name of the account group.
  - `note`: Additional notes.

#### **Bank Accounts (`bank_accounts`)**

- **Purpose**: Represent individual bank accounts.
- **Key Fields**:
  - `id`: Primary key.
  - `account_group_id`: Foreign key referencing `account_groups`.
  - `currency_id`: Foreign key referencing `currencies`.
  - `name`: Bank account name.
  - `include_in_total`: Boolean flag to include in total calculations.
  - `is_visible`: Boolean flag for visibility.
  - `created_at`: Account creation date.
  - `closed_at`: Account closure date (nullable).

#### **Cards (`cards`)**

- **Purpose**: Manage credit or debit cards linked to bank accounts.
- **Key Fields**:
  - `id`: Primary key.
  - `bank_account_id`: Foreign key referencing `bank_accounts`.
  - `name`: Card name.
  - `card_number`: Unique card number.
  - `created_at`: Card issuance date.
  - `closed_at`: Card closure date (nullable).

### **Usage Scenarios**

#### **User Registration**

1. **Collect User Info**: Login credentials, base currency.
2. **Create User**: Insert into `users` with hashed password.
3. **Initialize Account Groups**: Optionally create default groups.

#### **Adding a Bank Account**

1. **Gather Details**: Account name, currency, notes.
2. **Check or Create Group**: Ensure `account_group` exists.
3. **Insert Account**: Add to `bank_accounts`.

#### **Linking a Card**

1. **Collect Card Info**: Name, number, associated account.
2. **Insert Card**: Add to `cards`, linking to `bank_accounts`.

---

## **4. Financial Transactions**

### **Tables**

- `transactions`
- `transfers`
- `incomes`

### **Explanation and Workflows**

#### **Transactions (`transactions`)**

- **Purpose**: Record all financial activities.
- **Key Fields**:
  - `id`: Primary key.
  - `bank_account_id`: Foreign key referencing `bank_accounts`.
  - `card_id`: Foreign key referencing `cards` (nullable).
  - `amount`: Transaction amount.
  - `currency_id`: Foreign key referencing `currencies`.
  - `user_base_amount`: Amount converted to user's base currency.
  - `exchange_rate`: Exchange rate at the time of transaction.
  - `transaction_type`: Type of transaction (e.g., income, expense, transfer).
  - `related_entity_id`: Reference to related entity.
  - `description`: Description of the transaction.
  - `created_at`: Timestamp.

#### **Transfers (`transfers`)**

- **Purpose**: Handle account-to-account transfers, including currency conversions.
- **Key Fields**:
  - `id`: Primary key.
  - `from_transaction_id`: Foreign key to source `transactions` record.
  - `to_transaction_id`: Foreign key to destination `transactions` record.
  - `from_account_id`: Foreign key referencing source `bank_accounts`.
  - `to_account_id`: Foreign key referencing destination `bank_accounts`.
  - `amount_from`: Amount deducted from source account.
  - `amount_to`: Amount credited to destination account.
  - `amount_user_base`: Amount in user's base currency.
  - `exchange_rate_from`: Exchange rate from source currency.
  - `exchange_rate_to`: Exchange rate to destination currency.
  - `description`: Transfer description.
  - `created_at`: Timestamp.

#### **Incomes (`incomes`)**

- **Purpose**: Record income transactions like salaries or interest.
- **Key Fields**:
  - `id`: Primary key.
  - `user_id`: Foreign key referencing `users`.
  - `transaction_id`: Foreign key referencing `transactions`.
  - `source`: Income source.
  - `amount`: Amount in account currency.
  - `currency_id`: Foreign key referencing `currencies`.
  - `user_base_amount`: Amount in user's base currency.
  - `exchange_rate`: Exchange rate at the time of income.
  - `received_date`: Date received.
  - `description`: Income description.

### **Usage Scenarios**

#### **Recording a Transfer**

1. **Create Source Transaction**: Negative amount from source account.
2. **Create Destination Transaction**: Positive amount to destination account.
3. **Record Transfer**: Insert into `transfers` linking both transactions.

#### **Recording an Income**

1. **Create Transaction**: Positive amount in `transactions`.
2. **Insert Income**: Add record to `incomes` linking the transaction.

---

## **5. Expense Tracking and Analysis**

### **Tables**

- `expenses`
- `expense_items`

### **Explanation and Workflows**

#### **Expenses (`expenses`)**

- **Purpose**: Record expense transactions.
- **Key Fields**:
  - `id`: Primary key.
  - `user_id`: Foreign key referencing `users`.
  - `transaction_id`: Foreign key referencing `transactions`.
  - `shop_id`: Foreign key referencing `shops` (nullable).
  - `amount`: Expense amount.
  - `currency_id`: Foreign key referencing `currencies`.
  - `user_base_amount`: Amount in user's base currency.
  - `exchange_rate`: Exchange rate at the time of expense.
  - `expense_date`: Date of expense.
  - `description`: Expense description.

#### **Expense Items (`expense_items`)**

- **Purpose**: Associate purchased products with expenses.
- **Key Fields**:
  - `id`: Primary key.
  - `expense_id`: Foreign key referencing `expenses`.
  - `product_id`: Foreign key referencing `products`.
  - `quantity`: Quantity purchased.
  - `unit_price`: Price per unit.
  - `total_price`: Total price (quantity × unit_price).
  - `description`: Item description.

### **Usage Scenarios**

#### **Recording an Expense**

1. **Create Transaction**: Negative amount in `transactions`.
2. **Insert Expense**: Add record to `expenses` linking the transaction.
3. **Add Expense Items**: For each product purchased, insert into `expense_items`.

#### **Analyzing Expenses**

1. **Retrieve Expenses**: Query `expenses` within a date range.
2. **Summarize Data**: Group by categories, shops, or products.
3. **Visualize Spending**: Generate reports or charts to highlight spending patterns.

---

## **6. Appendix**

### **Full DBML Schema**

```DBML
Table product_categories {
  id   integer       [pk, increment]
  name varchar(255)  [not null, unique, note: 'Category name']
}

Table products {
  id                  integer       [pk, increment]
  name                varchar(255)  [not null, unique, note: 'Product name']
  barcode             varchar(50)   [not null, unique, note: 'Product barcode']
  product_category_id integer       [not null, ref: > product_categories.id, note: 'Product category']
  unit_quantity       decimal(10,3) [not null, note: 'Unit quantity (e.g., 1.5)']
  unit                varchar(10)   [not null, note: 'Unit of measurement (e.g., kg, l)']
}

Table shops {
  id   integer       [pk, increment]
  name varchar(255)  [not null, unique, note: 'Shop name']
}

Table product_price_history {
  id             integer       [pk, increment]
  product_id     integer       [not null, ref: > products.id, note: 'Product reference']
  shop_id        integer       [not null, ref: > shops.id, note: 'Shop reference']
  price          decimal(15,2) [not null, note: 'Price of the product']
  quantity       decimal(10,3) [not null, note: 'Quantity purchased']
  effective_date timestamp     [not null, default: `now()`, note: 'Date when the price was effective']
}

Table currencies {
  id            integer       [pk, increment]
  name          varchar(50)   [not null, unique, note: 'Currency name']
  iso_code      char(3)       [not null, unique, note: 'ISO currency code']
  exchange_rate decimal(18,8) [not null, default: 1.0, note: 'Exchange rate to base currency']
  updated_at    timestamp     [not null, default: `now()`, note: 'Exchange rate last updated at']
}

Table users {
  id               integer       [pk, increment]
  login            varchar(255)  [not null, unique, note: 'User login']
  password_hash    varchar(255)  [not null, note: 'Hashed user password']
  base_currency_id integer       [not null, ref: > currencies.id, note: 'User\'s base currency']
  created_at       timestamp     [not null, default: `now()`, note: 'User account creation date']
}

Table account_groups {
  id       integer       [pk, increment]
  user_id  integer       [not null, ref: > users.id, note: 'Owner of the account group']
  name     varchar(255)  [not null, note: 'Account group name']
  note     text          [note: 'Additional notes']
}

Table bank_accounts {
  id                integer       [pk, increment]
  account_group_id  integer       [not null, ref: > account_groups.id, note: 'Associated account group']
  currency_id       integer       [not null, ref: > currencies.id, note: 'Currency of the bank account']
  name              varchar(255)  [not null, note: 'Bank account name']
  note              text          [note: 'Additional notes']
  include_in_total  boolean       [not null, default: true, note: 'Include in total calculations']
  is_visible        boolean       [not null, default: true, note: 'Visibility status']
  created_at        timestamp     [not null, default: `now()`, note: 'Account creation date']
  closed_at         timestamp     [default: null, note: 'Account closure date']
}

Table cards {
  id              integer       [pk, increment]
  bank_account_id integer       [not null, ref: > bank_accounts.id, note: 'Linked bank account']
  name            varchar(255)  [not null, note: 'Card name']
  card_number     varchar(50)   [not null, unique, note: 'Card number']
  note            text          [note: 'Additional notes']
  created_at      timestamp     [not null, default: `now()`, note: 'Card issuance date']
  closed_at       timestamp     [default: null, note: 'Card closure date']
}

Table transactions {
  id                  integer       [pk, increment]
  bank_account_id     integer       [not null, ref: > bank_accounts.id, note: 'Associated bank account']
  card_id             integer       [ref: > cards.id, note: 'Associated card']
  amount              decimal(15,2) [not null, note: 'Transaction amount']
  currency_id         integer       [not null, ref: > currencies.id, note: 'Transaction currency']
  amount_user_base    decimal(15,2) [not null, note: 'Amount in user base currency']
  exchange_rate       decimal(18,8) [not null, note: 'Exchange rate at transaction time']
  transaction_type    varchar(50)   [not null, note: 'Transaction type']
  related_entity_id   integer       [note: 'Reference to related entity']
  description         text          [note: 'Transaction description']
  created_at          timestamp     [not null, default: `now()`, note: 'Transaction timestamp']
}

Table transfers {
  id                  integer       [pk, increment]
  from_transaction_id integer       [not null, ref: > transactions.id, note: 'Source transaction']
  to_transaction_id   integer       [not null, ref: > transactions.id, note: 'Destination transaction']
  from_account_id     integer       [not null, ref: > bank_accounts.id, note: 'Source account']
  to_account_id       integer       [not null, ref: > bank_accounts.id, note: 'Destination account']
  amount_from         decimal(15,2) [not null, note: 'Amount from source account']
  amount_to           decimal(15,2) [not null, note: 'Amount to destination account']
  amount_user_base    decimal(15,2) [not null, note: 'Amount in user base currency']
  exchange_rate_from  decimal(18,8) [not null, note: 'Exchange rate from source currency']
  exchange_rate_to    decimal(18,8) [not null, note: 'Exchange rate to destination currency']
  description         text          [note: 'Transfer description']
  created_at          timestamp     [not null, default: `now()`, note: 'Transfer timestamp']
}

Table incomes {
  id               integer       [pk, increment]
  user_id          integer       [not null, ref: > users.id, note: 'User receiving income']
  transaction_id   integer       [not null, ref: > transactions.id, note: 'Associated transaction']
  source           varchar(255)  [not null, note: 'Income source']
  amount           decimal(15,2) [not null, note: 'Income amount']
  currency_id      integer       [not null, ref: > currencies.id, note: 'Income currency']
  amount_user_base decimal(15,2) [not null, note: 'Amount in user base currency']
  exchange_rate    decimal(18,8) [not null, note: 'Exchange rate at income time']
  received_date    timestamp     [not null, default: `now()`, note: 'Date received']
  description      text          [note: 'Income description']
}

Table expenses {
  id               integer       [pk, increment]
  user_id          integer       [not null, ref: > users.id, note: 'User making expense']
  transaction_id   integer       [not null, ref: > transactions.id, note: 'Associated transaction']
  shop_id          integer       [ref: > shops.id, note: 'Shop of expense']
  amount           decimal(15,2) [not null, note: 'Expense amount']
  currency_id      integer       [not null, ref: > currencies.id, note: 'Expense currency']
  amount_user_base decimal(15,2) [not null, note: 'Amount in user base currency']
  exchange_rate    decimal(18,8) [not null, note: 'Exchange rate at expense time']
  expense_date     timestamp     [not null, default: `now()`, note: 'Date of expense']
  description      text          [note: 'Expense description']
}

Table expense_items {
  id            integer       [pk, increment]
  expense_id    integer       [not null, ref: > expenses.id, note: 'Associated expense']
  product_id    integer       [not null, ref: > products.id, note: 'Purchased product']
  quantity      decimal(10,3) [not null, note: 'Quantity']
  unit_price    decimal(15,2) [not null, note: 'Price per unit']
  total_price   decimal(15,2) [not null, note: 'Total price']
  description   text          [note: 'Item description']
}
```

---
