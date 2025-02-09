# Budget App documentation.

## **1. Products and Product Management**

### **Tables Involved**

- `products`
- `product_categories`
- `product_price_history`
- `shops`

### **Explanation and Workflows**

#### **Products Table**

The `products` table is the cornerstone for managing product information. It stores unique details about each product,
ensuring efficient tracking and retrieval.

- **Key Fields**:
    - `name`: Unique identifier for the product name.
    - `barcode`: Universal barcode for product identification.
    - `product_category_id`: Links to `product_categories` for product classification.
    - `unit_quantity` and `unit`: Define the standard measurement for the product (e.g., 1.5 liters).

#### **Product Categories Table**

This table categorizes products into logical groupings.

- **Usage**:
    - Simplifies product filtering and reporting.
    - Facilitates inventory management by grouping similar products.

#### **Product Price History Table**

Tracks historical pricing data for products across different shops.

- **Workflow**:
    - Each time a product's price changes, a new record is added.
    - Stores `price`, `quantity`, and `effective_date` to capture when and how pricing adjustments occur.

#### **Shops Table**

Stores information about shops where products are purchased or sold.

- **Usage**:
    - Essential for tracking where products are sourced.
    - Enables analysis of pricing variations across different shops.

---

### **Usage Scenarios**

#### **Adding a New Product**

1. **Determine Product Details**:
    - Gather product name, barcode, category, unit quantity, and unit.

2. **Create Product Category** (if not existing):
    - Check if the category exists in `product_categories`.
    - If not, add a new category.

3. **Insert into Products Table**:
    - Add the product to the `products` table with all relevant details.

4. **Log Initial Price**:
    - Add an entry in `product_price_history` with the initial price and shop details.

#### **Updating Product Price**

1. **Identify the Product**:
    - Use barcode or name to locate the product in the `products` table.

2. **Add Price History Record**:
    - Insert a new record into `product_price_history` with the updated price, shop, and effective date.

---

## **2. Currency Management**

### **Tables Involved**

- `currencies`

### **Explanation and Workflows**

#### **Currencies Table**

Manages different currencies and their exchange rates relative to the base currency.

- **Key Fields**:
    - `name` and `iso_code`: Identify the currency.
    - `exchange_rate`: Current rate compared to the base currency.
    - `updated_at`: Timestamp of the last exchange rate update.

### **Usage Scenarios**

#### **Updating Exchange Rates**

1. **Fetch Latest Rates**:
    - Retrieve current exchange rates from a reliable financial API.

2. **Update Currencies Table**:
    - For each currency, update the `exchange_rate` and `updated_at` fields.

3. **Consistency Check**:
    - Ensure all financial transactions use the updated rates from this point forward.

#### **Adding a New Currency**

1. **Insert Currency Details**:
    - Add the new currency to the `currencies` table with default exchange rates.

2. **Set Exchange Rate**:
    - Update the `exchange_rate` to reflect the current market rate.

---

## **3. User Account Management**

### **Tables Involved**

- `users`
- `account_groups`
- `bank_accounts`
- `cards`

### **Explanation and Workflows**

#### **Users Table**

Stores essential user information, including authentication details and base currency preference.

- **Key Fields**:
    - `login`: User's unique username.
    - `password_hash`: Securely stored password.
    - `base_currency_id`: User's chosen currency for default transactions.

#### **Account Groups Table**

Allows users to organize their bank accounts into logical groups (e.g., savings, checking).

- **Usage**:
    - Enhances user experience by categorizing accounts.

#### **Bank Accounts Table**

Represents individual bank accounts owned by users.

- **Key Attributes**:
    - `currency_id`: Currency in which the account operates.
    - `include_in_total`: Indicates if the account should be included in total balance calculations.
    - `is_visible`: Controls visibility in the user's interface.

#### **Cards Table**

Manages credit or debit cards linked to bank accounts.

- **Important Fields**:
    - `bank_account_id`: Associates the card with a bank account.
    - `card_number`: Masked or tokenized for security.
    - `closed_at`: Indicates if the card is active or has been closed.

### **Usage Scenarios**

#### **User Registration**

1. **Collect User Information**:
    - Obtain login credentials and preferred base currency.

2. **Create User Record**:
    - Insert new user into the `users` table with a securely hashed password.

3. **Initialize Account Groups**:
    - Optionally, create default `account_groups` for the user (e.g., 'Personal', 'Business').

#### **Adding a Bank Account**

1. **Determine Account Details**:
    - Gather account name, currency, and any notes.

2. **Create Account Group** (if necessary):
    - If the relevant `account_group` doesn't exist, create one.

3. **Insert Bank Account**:
    - Add the new account to the `bank_accounts` table, linking it to the appropriate `account_group` and `currency`.

4. **Set Account Preferences**:
    - Adjust `include_in_total` and `is_visible` according to user preference.

#### **Linking a Card to an Account**

1. **Gather Card Information**:
    - Collect card name, number, and associated bank account.

2. **Insert Card Record**:
    - Add the card to the `cards` table, ensuring `bank_account_id` is correctly linked.

3. **Security Measures**:
    - Store card numbers securely, complying with data protection regulations.

#### **Closing a Bank Account or Card**

1. **Update Closure Date**:
    - Set `closed_at` to the current date in the relevant table (`bank_accounts` or `cards`).

2. **Adjust Visibility**:
    - Optionally, set `is_visible` to `false` if the account or card should be hidden from the user's interface.

3. **Maintain Historical Data**:
    - Keep records intact for reporting and compliance purposes.

---

## **4. Financial Transactions and Reporting**

### **Tables Involved**

- `transactions`
- `transfers`
- `incomes`
- `expenses`
- `expense_items`

### **Explanation and Workflows**

#### **Transfers**

- **Workflow**:
    - User initiates a transfer between two bank accounts (which may have different currencies).
    - Calculate the exchange rates and amounts in each currency, as well as in the user's base currency.
    - Create transactions reflecting the debit from the source account and the credit to the destination account.
    - Record the transfer in the `transfers` table, including transaction references and amounts.

- **Why Store Amounts in Different Currencies**:
    - Storing `amount_from`, `amount_to`, and `amount_user_base` ensures precision and avoids rounding errors.
    - Capturing exchange rates at the time of transfer provides accurate historical data.

#### **Incomes**

- **Workflow**:
    - User receives income into a bank account (e.g., salary, interest).
    - Create a transaction reflecting the credit to the bank account.
    - Record the income in the `incomes` table, linking it to the transaction.

- **Currency Consideration**:
    - Income may be in a different currency from the user's base currency; exchange rates are used to convert amounts.

#### **Expenses**

- **Workflow**:
    - User makes an expense, such as purchasing products from a store.
    - Create a transaction reflecting the debit from the bank account.
    - Record the expense in the `expenses` table, linking it to the transaction.
    - Use the `expense_items` table to record detailed information about purchased products.

- **Integration with Products**:
    - By linking expenses to products via `expense_items`, users can track spending by product, category, or shop.

- **Currency Consideration**:
    - Expenses may be in different currencies; exchange rates are used to convert amounts to the user's base currency.

### **Key Features**

- **Exchange Rates**: All financial tables capture exchange rates at the time of the transaction to ensure accurate
  conversions and reporting.

- **User Base Amounts**: Storing amounts in the user's base currency simplifies reporting and financial analysis.

- **Data Integrity**: Referential integrity is maintained through foreign keys, ensuring that all transactions, incomes,
  expenses, and transfers are properly linked.

- **Flexibility**: The schema accommodates multiple currencies, various transaction types, and detailed tracking of
  financial activities.

### **Usage Scenarios**

#### **Recording a Transfer**

1. **Create Transactions**:
    - **Source Account Transaction**:
        - `bank_account_id`: Source account
        - `amount`: Negative amount deducted
        - `currency_id`: Source account currency
        - `user_base_amount`: Calculated using `exchange_rate_from`
        - `transaction_type`: 'transfer'
    - **Destination Account Transaction**:
        - `bank_account_id`: Destination account
        - `amount`: Positive amount credited
        - `currency_id`: Destination account currency
        - `user_base_amount`: Calculated using `exchange_rate_to`
        - `transaction_type`: 'transfer'

2. **Create Transfer Record**:
    - Reference both transactions
    - Record amounts and exchange rates

#### **Recording an Income**

1. **Create Transaction**:
    - `bank_account_id`: Account receiving income
    - `amount`: Positive income amount
    - `currency_id`: Currency of the income
    - `user_base_amount`: Calculated using exchange rate
    - `transaction_type`: 'income'

2. **Create Income Record**:
    - Link to transaction
    - Record source, amount, exchange rate

#### **Recording an Expense**

1. **Create Transaction**:
    - `bank_account_id`: Account used for expense
    - `amount`: Negative expense amount
    - `currency_id`: Currency of the expense
    - `user_base_amount`: Calculated using exchange rate
    - `transaction_type`: 'expense'

2. **Create Expense Record**:
    - Link to transaction
    - Record shop, amount, exchange rate

3. **Create Expense Items**:
    - For each product purchased, create an `expense_items` record
    - Link to `expenses` and `products`

---

## **5. Appendix**

### **Full DBML Schema**

```DBML
// Use DBML to define your database structure
// Docs: https://dbml.dbdiagram.io/docs

Table products {
  id                  integer       [primary key, increment]
  name                varchar(255)  [not null, unique, note: 'Name of the product']
  barcode             varchar(50)   [not null, unique, note: 'Product barcode']
  product_category_id integer       [not null, ref: > product_categories.id, note: 'Reference to product category']
  unit_quantity       decimal(10,3) [not null, note: 'Quantity in units (e.g., 1.5 for liters or kg)']
  unit                varchar(10)   [not null, note: 'Unit of quantity (e.g., l, kg)']
}


Table product_categories {
  id   integer       [primary key, increment]
  name varchar(255)  [not null, unique, note: 'Category name']
}


Table shops {
  id   integer       [primary key, increment]
  name varchar(255)  [not null, unique, note: 'Shop name']
}


Table product_price_history {
  id          integer       [primary key, increment]
  product_id  integer       [not null, ref: > products.id, note: 'Reference to the product']
  shop_id     integer       [not null, ref: > shops.id, note: 'Reference to the shop']
  price       decimal(10,2) [not null, note: 'Price of the product']
  quantity    decimal(10,3) [not null, note: 'Quantity in units (e.g., 1.5 for kg or l)']
  effective_date timestamp  [not null, default: `now()`, note: 'Date when the price was effective']
}


Table currencies {
  id            integer       [primary key, increment]
  name          varchar(50)   [not null, unique, note: 'Currency name']
  iso_code      char(3)       [not null, unique, note: 'ISO currency code (e.g., USD, EUR)']
  exchange_rate decimal(18,8) [not null, default: 1.0, note: 'Exchange rate to base currency']
  updated_at    timestamp     [not null, default: `now()`, note: 'Exchange rate last updated at']
}


Table users {
  id               integer       [primary key, increment]
  login            varchar(255)  [not null, unique, note: 'User login']
  password_hash    varchar(255)  [not null, note: 'Hashed user password']
  base_currency_id integer       [not null, ref: > currencies.id, note: 'User\'s base currency']
  created_at       timestamp     [not null, default: `now()`, note: 'User account creation date']
}


Table account_groups {
  id       integer       [primary key, increment]
  user_id  integer       [not null, ref: > users.id, note: 'Owner of the account group']
  name     varchar(255)  [not null, note: 'Account group name']
  note     text          [note: 'Additional notes about the account group']
}


Table bank_accounts {
  id                integer       [primary key, increment]
  account_group_id  integer       [not null, ref: > account_groups.id, note: 'Associated account group']
  currency_id       integer       [not null, ref: > currencies.id, note: 'Currency of the bank account']
  name              varchar(255)  [not null, note: 'Bank account name']
  note              text          [note: 'Additional notes about the bank account']
  include_in_total  boolean       [not null, default: true, note: 'Include in total calculations']
  is_visible        boolean       [not null, default: true, note: 'Visibility status of the account']
  created_at        timestamp     [not null, default: `now()`, note: 'Account creation date']
  closed_at         timestamp     [default: null, note: 'Account closure date']
}


Table cards {
  id              integer       [primary key, increment]
  bank_account_id integer       [not null, ref: > bank_accounts.id, note: 'Linked bank account']
  name            varchar(255)  [not null, note: 'Card name']
  card_number     varchar(50)   [not null, unique, note: 'Card number']
  note            text          [note: 'Additional notes about the card']
  created_at      timestamp     [not null, default: `now()`, note: 'Card issuance date']
  closed_at       timestamp     [default: null, note: 'Card closure date']
}

Table transactions {
  id                  integer       [primary key, increment]
  bank_account_id     integer       [not null, ref: > bank_accounts.id, note: 'Bank account associated with the transaction']
  amount              decimal(15,2) [not null, note: 'Transaction amount (positive for credit, negative for debit)']
  currency_id         integer       [not null, ref: > currencies.id, note: 'Currency of the transaction']
  user_base_amount    decimal(15,2) [not null, note: 'Transaction amount in user base currency']
  exchange_rate       decimal(18,8) [not null, note: 'Exchange rate to user base currency at the time of transaction']
  transaction_type    varchar(50)   [not null, note: 'Type of transaction (e.g., transfer, income, expense)']
  note                text          [note: 'Description or notes about the transaction']
  related_entity_id   integer       [note: 'Reference to related entity (transfer id, income id, expense id)']
  created_at          timestamp     [not null, default: `now()`, note: 'Transaction creation timestamp']
}

Table incomes {
  id                  integer       [primary key, increment]
  user_id             integer       [not null, ref: > users.id, note: 'User receiving the income']
  transaction_id      integer       [not null, ref: > transactions.id, note: 'Associated transaction']
  source              varchar(255)  [not null, note: 'Source of the income']
  amount              decimal(15,2) [not null, note: 'Income amount in account currency']
  currency_id         integer       [not null, ref: > currencies.id, note: 'Currency of the income']
  user_base_amount    decimal(15,2) [not null, note: 'Income amount in user base currency']
  exchange_rate       decimal(18,8) [not null, note: 'Exchange rate to user base currency at time of income']
  income_date         timestamp     [not null, default: `now()`, note: 'Date the income was received']
  note                text          [note: 'Additional notes about the income']
}

Table transfers {
  id                  integer       [primary key, increment]
  from_transaction_id integer       [not null, ref: > transactions.id, note: 'Transaction deducting from source account']
  to_transaction_id   integer       [not null, ref: > transactions.id, note: 'Transaction adding to destination account']
  from_account_id     integer       [not null, ref: > bank_accounts.id, note: 'Source bank account']
  to_account_id       integer       [not null, ref: > bank_accounts.id, note: 'Destination bank account']
  amount_from         decimal(15,2) [not null, note: 'Amount deducted from source account (in source currency)']
  amount_to           decimal(15,2) [not null, note: 'Amount credited to destination account (in destination currency)']
  amount_user_base    decimal(15,2) [not null, note: 'Amount in user\'s base currency']
  exchange_rate_from  decimal(18,8) [not null, note: 'Exchange rate from source currency to base currency at time of transfer']
  exchange_rate_to    decimal(18,8) [not null, note: 'Exchange rate from destination currency to base currency at time of transfer']
  created_at          timestamp     [not null, default: `now()`, note: 'Transfer creation timestamp']
}

Table expenses {
  id                  integer       [primary key, increment]
  user_id             integer       [not null, ref: > users.id, note: 'User who made the expense']
  transaction_id      integer       [not null, ref: > transactions.id, note: 'Associated transaction']
  shop_id             integer       [ref: > shops.id, note: 'Shop where the expense occurred']
  amount              decimal(15,2) [not null, note: 'Expense amount in account currency']
  currency_id         integer       [not null, ref: > currencies.id, note: 'Currency of the expense']
  user_base_amount    decimal(15,2) [not null, note: 'Expense amount in user base currency']
  exchange_rate       decimal(18,8) [not null, note: 'Exchange rate to user base currency at time of expense']
  expense_date        timestamp     [not null, default: `now()`, note: 'Date of the expense']
  note                text          [note: 'Additional notes about the expense']
}

Table expense_items {
  id          integer       [primary key, increment]
  expense_id  integer       [not null, ref: > expenses.id, note: 'Associated expense']
  shop_id     integer       [ref: > shops.id, note: 'Shop where the product was purchased']
  product_id  integer       [not null, ref: > products.id, note: 'Purchased product']
  quantity    decimal(10,3) [not null, note: 'Quantity of the product purchased']
  unit_price  decimal(15,2) [not null, note: 'Unit price of the product in expense currency']
  total_price decimal(15,2) [not null, note: 'Total price (quantity * unit_price)']
}
```

---
