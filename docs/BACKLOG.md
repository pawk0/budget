# Backlog

Work set aside for later: backend features the frontend will need, known limits of the API, and
tooling and CI ideas (mostly from comparing this repo with the CI of `pawk0/videx` and
`pawk0/StreamDL`). Not commitments. Written in December 2026; check the code before starting
one, as details may have changed.

## Backend features before the frontend

Done: operation ids and error responses in the OpenAPI schema; paging, sorting and filters for
incomes, expenses and transfers; refresh tokens, logout and the current-password check; creating
an expense with its items and payment splits in one request, and replacing them and its tags in
one `PATCH`; summaries (`/api/summaries/...`); account history (`/api/bank-accounts/{id}/history`);
searching shops and products by name (`q`, products by barcode too); default income, product and
liability categories for a new user (`DEFAULT_*_CATEGORIES` in `backend/app/crud/users.py`).

Can wait until the frontend has started:

- Fetch exchange rates automatically (e.g. from the NBP API for PLN); they are entered by hand.
- Import and export transactions as CSV.

## Limits of the transaction lists

`GET /api/incomes`, `/api/expenses` and `/api/transfers` (`list_transactions` in
`backend/app/crud/common.py`). Lift one when a screen needs it.

- **Sorted by date only.** An expense's amount is computed from its payment splits, not stored,
  so sorting expenses by amount needs that sum in SQL (incomes and transfers have amount columns).
- **One tag per request.** `tag_id` takes a single tag; several tags, matching any or all of
  them, would need a list parameter.
- **Offset paging.** A row added or deleted while someone pages shifts the later pages by one.
  Keyset paging on `(date, id)` would not, at the cost of jumping to page N.
- **Days are UTC days.** `date_from` and `date_to` are whole days in UTC, as exchange rates are,
  so a transaction at 00:30 in Poland falls on the day before. A user time zone would have to
  change both.

## Limits of the summaries

`backend/app/crud/summaries.py`. Lift one when a screen needs it.

- **Months and days are UTC**, as in the transaction lists: an expense at 00:30 on 1 March in
  Poland falls in February.
- **Net worth is only for now.** It uses current balances at the latest exchange rates; a chart of
  net worth over time would need balances as of past dates and the rates of those dates.
- **`is_included_in_total` affects only net worth.** The monthly and spending summaries count
  every own account. If an excluded account should also stay out of income and spending, money
  moved between it and an included account would have to count as crossing the boundary.
- **Rows are added up in Python**, so that each is converted exactly as it shows itself; the
  number of queries does not grow with the rows, but the time does. Fine for a personal budget;
  move the sums into SQL if a summary of many years gets slow.

## Frontend

`frontend/`. Things the screens so far have left for later.

- **Playwright report.** A failed end-to-end test in CI shows only in the log; uploading
  `playwright-report` (with `actions/upload-artifact`) on failure would keep its traces.
- **TypeScript 7.** Dependabot holds `typescript` below 6.1, because typescript-eslint supports no
  later version; lift that in `.github/dependabot.yml` once it does.
- **Account history filters.** The account page pages through the whole history; the API also
  takes `date_from`, `date_to` and `order`, which the page does not offer yet.
- **Links from the history.** An entry names its income category, shop or other account but
  links nowhere; link it to the income, expense or transfer once they have pages.
- **Tags on incomes and transfers.** Their forms offer no tags, nor their lists a tag filter
  (`tag_id`). A new one can take `tag_ids`, but `PATCH` cannot, so editing an income's tags
  would take a request per tag added or removed; a `PATCH` that replaces `tag_ids`, as an
  expense's does, would make it one. The tags page lists how many of each have a tag, but links
  to none of them, as no list filters by tag yet.
- **Merging shops and products.** The settings rename and delete them, but a duplicate that
  expenses already use (two names for one shop) cannot be deleted, and nothing moves its
  expenses to the other; that would take an endpoint that merges one into another.
- **Lists loaded whole.** The shops and products pages load all of them and filter in the
  browser (products 50 to a page). Fine for a personal budget; past a few thousand products, use
  the API's search (`q`) and paging instead.
- **Expense filters.** The expenses page filters by account, shop, product category and days,
  not by tag (`tag_id`), and lists them newest first only (see "Sorted by date only" above).
- **New categories in forms.** The income and expense forms start a new category at the top
  level; the settings move it under another afterwards.
- **Exchange rates.** Rates are entered by hand for a day (`/api/currencies/update-rates`),
  except a custom currency's, which that endpoint leaves out: it is changed by editing the
  currency, and applies from today only. A rate entered by mistake can be replaced, by entering
  another for its day, but not removed; no endpoint deletes one.
- **Liabilities.** The page shows each one's terms and how much of what was borrowed has been
  repaid, but not how many instalments are paid or when the last is due: the API records
  transfers into the loan account, not which instalment each one is. The loan account's page
  does not link to its liability either.
- **Dashboard.** It shows the current month (in UTC, as the summaries count months) and the 12
  before it; there is no way to look at an earlier month or a range of one's own, though the API
  takes one (`from_month`, `to_month`, `date_from`, `date_to`). Its chart has a tooltip for the
  mouse only; keyboard and screen reader users get the same amounts from its table.
- **Narrow screens.** The main navigation does not wrap or collapse, so on a phone the header is
  wider than the screen; it needs a menu there.
- **Totals of a list.** The incomes and transfers pages show no sum of what matches their
  filters; they load 50 rows a page, so the API would have to return the sum.

## Tooling and CI

### Parallel tests

The suite takes about 20 s. StreamDL runs its tests with `pytest-xdist` (`-n auto`). Each test
here gets its own in-memory SQLite engine (`backend/tests/conftest.py`), so it is likely safe.
`backend/app/config.py` reads the environment at import, but `test_config.py` restores the
environment and reloads `config` after each test. Run the suite in random order a few times
(`pytest-randomly`) before turning xdist on by default.

### Revisit when the project changes

- **A Dockerfile is added**: add a CI job that builds the image, starts it and checks
  `/api/health` (videx's `docker` job), a check that its Python matches `.python-version`, and the
  `docker` ecosystem in `.github/dependabot.yml`.
- **OS-specific code appears** (`sys.platform`, `os.name`): run tests on
  `windows-latest` too and combine coverage from both runs, as both siblings do (needs
  `relative_files = true` and `[tool.coverage.paths]`).
- **`requirements*.txt` are added**: check in CI that they match `uv.lock` (StreamDL's
  `lockfile` job). `uv sync --locked` already fails on a stale `uv.lock`.
- **Coverage grows**: the backend's floor in CI is 95% (99% at the time of writing), the
  frontend's 93% of statements and lines, 92% of functions and 85% of branches (`vite.config.ts`;
  95.6%, 95.5%, 94.8% and 87.2% at the time of writing). Raise them so they cannot quietly drop.

### Repository settings to check on GitHub

`.github/dependabot.yml` configures version updates only. Turn on Dependabot alerts and
security updates (Settings → Code security) so vulnerable dependencies get PRs without the
7-day cooldown.
