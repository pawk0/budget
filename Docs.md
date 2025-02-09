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

---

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

---

---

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

### **Extended Usage Scenarios**

#### **Generating Financial Reports**

1. **Aggregate Transactions**:
    - Query the `transactions` table to retrieve all transactions within a specified date range.

2. **Convert Amounts to Base Currency**:
    - Use `amount_user_base` for consistency in reporting.

3. **Categorize Transactions**:
    - Group by `transaction_type` to separate incomes, expenses, and transfers.

4. **Analyze Spending Habits**:
    - Drill down into `expenses` and `expense_items` to see detailed spending patterns.

#### **Audit Trail and Compliance**

1. **Maintain Detailed Records**:
    - Ensure all financial transactions are accurately recorded with timestamps and related entities.

2. **Access Historical Data**:
    - Preserve historical exchange rates and transaction details for auditing purposes.

#### **Handling Refunds and Chargebacks**

1. **Record the Refund Transaction**:
    - Create a new transaction with a positive amount for refunds to the bank account.

2. **Link to Original Expense**:
    - Use `related_entity_id` in `transactions` or `expenses` to reference the original transaction.

3. **Update Expense Records**:
    - Adjust the `expenses` and `expense_items` entries if necessary to reflect the refund.

#### **Price Comparison and Optimizations**

1. **Compare Prices Across Shops**:
    - Query `product_price_history` to compare prices of the same product at different shops.

2. **Recommend Best Deals**:
    - Advise users where to purchase based on price trends and historical data.

3. **Automate Alerts**:
    - Notify users when prices drop for products they're interested in.

---

## **5. User Engagement and Personalization**

### **Usage Scenarios**

#### **Customized Dashboards**

1. **Personalize Content**:
    - Display user-specific data such as account balances and recent transactions.

2. **Widgets and Reports**:
    - Allow users to add widgets showing net worth or expense breakdowns.

---

## **6. Integration with External Services**

### **Usage Scenarios**

#### **Expense Receipt Scanning**

1. **OCR Technology**:
    - Implement Optical Character Recognition to extract data from scanned receipts.

2. **Auto-Populate Expenses**:
    - Automatically fill in expense details and link to products using barcode and product data.

3. **Verification Workflow**:
    - Allow users to review and confirm automatically extracted data for accuracy.
    - 
---
