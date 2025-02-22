### Core Validation & Business Rules

#### Financial Validation

- Expense amounts validation
- Payment split validation:
    - Sum of splits must equal total expense amount
    - Prevent negative splits
- Base currency changes:
    - Block if existing transactions exist
    - Require validation for updates

#### Data Integrity

- Cascading considerations for deletions
- Implement case-insensitive uniqueness for names in models
- Block product deletion if referenced in expense items
- Category deletion impact on product relationships
- Shop deletion impact on expense records

#### Custom Exceptions

- Create domain-specific exceptions:
    - `InsufficientFundsError`
    - `CurrencyMismatchError`
    - etc.

### Account Management

#### Balance Tracking

- Cache account balances with periodic reconciliation
- Maintain account snapshots for balance history reporting
- Filter hidden accounts from totals unless explicitly requested

### Product & Pricing Features

#### Product Management

- Add full-text search indexes for products (names/barcodes)
- Support price comparisons across shops
- Price accuracy:
    - Store with proper currency rounding rules
    - Calculate and display unit prices (per kg/L)
- Support fractional quantities (e.g., 0.5 kg)
- Support expense returns


### Receipt Management

#### Basic Features

- Optional receipt image attachment support

#### OCR Integration

- Implement receipt scanning with OCR
- Auto-populate expense details:
    - Extract and match product data
    - Link card/account if detected
- User verification workflow for extracted data

### Technical Considerations

#### Performance

- Implement pagination
- Cache strategy for account balances
- Indexing for full-text search

#### Data Storage

- Receipt image storage
- Historical data snapshots
- Price history tracking
