### **Notes for Application Logic**

- Foreign Key Validation:
    - Ensure referenced records (e.g., `products.id in product_prices`) belong to the same user as the parent record.
    - Example: When inserting into `product_prices`, validate that `product_prices.user_id = products.user_id`.
- Soft-deleted records must be Filter out by checking `WHERE deleted_at IS NULL`.
- Ensure all `DELETE` operations set `deleted_at` instead of hard-deleting records.
- Filter out soft-deleted records in queries (e.g., `WHERE deleted_at IS NULL`).
- The `users.base_currency_id` must reference a currency owned by the user (`currencies.user_id = users.id`).
- When updating `currencies.exchange_rate` **do not retroactively update** existing transactions/prices, as this would
  distort historical data.
- When a user is soft-deleted (users.deleted_at) Cascade soft-delete all their data (e.g., mark deleted_at in products,
  transfers, etc.).
- **Unique Constraints Enforcement:**
    - **Handle conflicts gracefully** when a user tries to create duplicate names (e.g., two shops named "Walmart").
    - Example: Return an error: `Shop name "Walmart" already exists.`
    - Use database-level constraints (`UNIQUE` indexes) as a safety net, but validate in the app first for better UX.
- **Data Export/Import:**
    - During data import, ensure **user ownership** and **unique constraints** are respected.
    - Example: When importing `products`, map `product_category_id` to the user’s existing categories.
    - Sanitize inputs to prevent SQL injection or malformed data.
- **Base Currency of the User:**
    - User should not be able to change base currency to other with different `id`. If any transactions already exist.
    - User should not be able to change base currency's exchange rate field.
    - User should be able to change base currency's `name` or `iso_code` (remember about `unique` constraints)
- **When Creating a Split expense payment**:
    - Convert `amount_in_transaction_currency` to both:
        - `amount_in_account_currency` (using the account’s exchange rate).
        - `amount_in_user_currency` (using the user’s base currency rate).
- **When Updating an Expense**:
    - Recalculate all splits’ `amount_in_user_currency` if the user’s base currency changes.

---
---

### **Usage Scenarios**

#### **Customized Dashboards**

1. **Personalize Content**:
    - Display user-specific data such as account balances and recent transactions.

2. **Widgets and Reports**:
    - Allow users to add widgets showing net worth or expense breakdowns.

---

#### **Expense Receipt Scanning**

1. **OCR Technology**:
    - Implement Optical Character Recognition to extract data from scanned receipts.

2. **Auto-Populate Expenses**:
    - Automatically fill in expense details and link to products using barcode and product data.
    - If card number is on the receipt, fill card and linked bank account fields.

3. **Verification Workflow**:
    - Allow users to review and confirm automatically extracted data for accuracy.

---

#### **Additional todos**

- Compare Prices of products Across Shops
- price / kg or l in `product_prices` table (maybe a calculated field)
- split payments (pay for an expense with 2 or more accounts), (probably expense-level splits would be considered)
- indexes
- triggers
- what if for example product package size changes, but keeps it's barcode. How does the app handle that?

---

#### Prompt examples

- ensure app handles edge cases, maintains data integrity, and provides clear user feedback.