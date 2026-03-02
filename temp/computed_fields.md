---

### **1. `ExpenseItem.total_price` (Best Candidate for a Computed Field)**

- **Formula:** `total_price = quantity * unit_price`
- **Why Compute It:**
    - Avoids storing redundant data (prevents mismatches between `quantity`/`unit_price` and `total_price`).
    - Automatically updates when `quantity` or `unit_price` changes.
- **Implementation in SQLModel:**  
  Use a `@property` or Pydantic’s `computed_field` (Python 3.10+):

```python
from pydantic import computed_field


class ExpenseItem(SQLModel, table=True):
    quantity: Decimal = Field(max_digits=10, decimal_places=4)
    unit_price: Decimal = Field(max_digits=15, decimal_places=2)

    @computed_field  # Requires Pydantic v2.10+
    @property
    def total_price(self) -> Decimal:
        return self.quantity * self.unit_price
```

**Tradeoffs:**

- ❗ **Cannot use in database queries** unless you materialize the value (e.g., via triggers).
- ✅ **Guaranteed consistency** with source fields.

---

### **2. `Expense.total_amount` (Compute vs. Store)**

- **Formula:** `total_amount = sum(item.total_price for item in expense_items)`
- **Options:**
    1. **Computed Field:**
       ```python
       class Expense(SQLModel, table=True):
           @computed_field
           @property
           def total_amount(self) -> Decimal:
               return sum(item.total_price for item in self.expense_items)
       ```  
        - **Pros:** Always accurate.
        - **Cons:** Slow for large datasets (requires loading all items).

    2. **Stored Field with Triggers:**  
       Use database triggers (e.g., PostgreSQL `BEFORE INSERT/UPDATE`) to calculate `total_amount` automatically.
        - **Pros:** Fast for queries.
        - **Cons:** Requires database-specific code.

    3. **Hybrid Approach:**
        - Keep `total_amount` as a stored field.
        - Recalculate it in the ORM layer when items change (e.g., via SQLAlchemy events).

---

### **3. `Expense.amount_in_user_currency` (Compute Dynamically)**

- **Formula:**
  ```python
  amount_in_user_currency = total_amount * user.base_currency.exchange_rate
  ```  
- **Implementation:**  
  Compute this on-demand in the API layer or via a property:
  ```python
  class Expense(SQLModel, table=True):
      @computed_field
      @property
      def amount_in_user_currency(self) -> Decimal:
          return self.total_amount * self.user.base_currency.exchange_rate
  ```  
- **Why:**
    - Exchange rates change over time, making stored values obsolete.
    - Always use the latest rate for accuracy.

---

### **Final Recommendations**

| Field                             | Approach                         | Notes                                                           |
|-----------------------------------|----------------------------------|-----------------------------------------------------------------|
| `ExpenseItem.total_price`         | **Computed Field** (`@property`) | Eliminates redundancy, ensures consistency.                     |
| `Expense.total_amount`            | **Stored + Trigger**             | Use triggers to auto-update; balances performance and accuracy. |
| `Expense.amount_in_user_currency` | **Computed on Demand**           | Avoid storing due to volatile exchange rates.                   |

---

### **Example Workflow**

```python
# Create an expense item (total_price is computed)
item = ExpenseItem(quantity=Decimal("2.0"), unit_price=Decimal("3.99"))
print(item.total_price)  # Output: 7.98

# Create an expense (total_amount calculated via trigger)
expense = Expense(user_id=1, shop_id=1, transaction_currency_id=1)
expense.expense_items.append(item)
session.add(expense)
session.commit()

# amount_in_user_currency computed dynamically
print(expense.amount_in_user_currency)  # Uses current exchange rate
```

---

### **Key Takeaways**

- **Computed Fields** reduce redundancy but may impact performance.
- **Stored Fields** are faster but require triggers/events for consistency.
- **Hybrid Solutions** often provide the best balance.

Use SQLAlchemy events or database triggers for critical aggregations like `total_amount` to ensure efficiency and
accuracy.