### **Notes for Application Logic**
- Foreign Key Validation:
  - Ensure referenced records (e.g., `products.id in product_prices`) belong to the same user as the parent record.
  - Example: When inserting into `product_prices`, validate that `product_prices.user_id = products.user_id`.
- Soft-deleted records must be Filter out by checking `WHERE deleted_at IS NULL`.
- Ensure all `DELETE` operations set `deleted_at` instead of hard-deleting records.
- Filter out soft-deleted records in queries (e.g., `WHERE deleted_at IS NULL`).
- The `users.base_currency_id` must reference a currency owned by the user (`currencies.user_id = users.id`).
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