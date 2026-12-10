# Backlog

Work set aside for later: backend features the frontend will need, known limits of the API, and
tooling and CI ideas (mostly from comparing this repo with the CI of `pawk0/videx` and
`pawk0/StreamDL`). Not commitments. Written in December 2026; check the code before starting
one, as details may have changed.

## Backend features before the frontend

In the order suggested; the first two were done already (operation ids and error responses in
the OpenAPI schema; paging, sorting and filters for incomes, expenses and transfers).

- **Create an expense in one request.** A receipt with 5 items paid from 2 accounts takes 8
  requests today (the expense, each item, each payment split), and a failure halfway leaves a
  half-entered expense. Accept the items and splits in the `POST /api/expenses` body and store
  all or nothing; return them nested from `GET /api/expenses/{id}` too.
- **Auth.**
  - Tokens expire after 30 minutes (`ACCESS_TOKEN_EXPIRE_MINUTES`) and cannot be refreshed, so
    a user is logged out while typing in a receipt. Choose refresh tokens or an httpOnly cookie
    before the frontend's login code is written; a cookie also needs CSRF protection.
  - `PATCH /api/users/me` changes the password without the current one, so a stolen token is
    enough to take over the account. Require the current password to change it.
  - There is no way to log out (revoke a token) or to delete the account.
- **Summaries.** Nothing adds up rows across a period, so the frontend would have to download
  everything and repeat the currency rules. At least: income against spending per month,
  counted as the `AccountKind` docstring (`backend/app/enums.py`) describes (installments count,
  transfers between own accounts and loan payouts don't); spending by product category, shop and
  tag; net worth, the total of the accounts with `is_included_in_total` in the base currency.
- **Account history.** One feed per account that merges its incomes, payment splits and transfers
  both ways, with a running balance: the main screen of most budget apps, three requests merged
  by hand today.
- **Budgets and recurring transactions (decide first).** Nothing stores a spending limit or target
  (e.g. food: 1500 PLN a month), nor a transaction that repeats. This shapes the main screen, so
  decide it before the frontend has one.

Can wait until the frontend has started:

- Fetch exchange rates automatically (e.g. from the NBP API for PLN); they are entered by hand.
- Search for products and shops by name (a `q` parameter), for autocomplete.
- Import and export transactions as CSV.
- Give a new user a default set of categories.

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

## Tooling and CI

### Parallel tests

The suite takes about 20 s. StreamDL runs its tests with `pytest-xdist` (`-n auto`). Each test
here gets its own in-memory SQLite engine (`backend/tests/conftest.py`), so it is likely safe.
`backend/app/config.py` reads the environment at import, but `test_config.py` restores the
environment and reloads `config` after each test. Run the suite in random order a few times
(`pytest-randomly`) before turning xdist on by default.

### Revisit when the project changes

- **Frontend gets code**: add `javascript-typescript` to the CodeQL matrix
  (`.github/workflows/codeql.yml`), plus its lint and test steps to CI.
- **A Dockerfile is added**: add a CI job that builds the image, starts it and checks
  `/api/health` (videx's `docker` job), a check that its Python matches `.python-version`, and the
  `docker` ecosystem in `.github/dependabot.yml`.
- **OS-specific code appears** (`sys.platform`, `os.name`): run tests on
  `windows-latest` too and combine coverage from both runs, as both siblings do (needs
  `relative_files = true` and `[tool.coverage.paths]`).
- **`requirements*.txt` are added**: check in CI that they match `uv.lock` (StreamDL's
  `lockfile` job). `uv sync --locked` already fails on a stale `uv.lock`.
- **Coverage grows**: the floor in CI is 95% (99% at the time of writing). Raise it so it
  cannot quietly drop.

### Repository settings to check on GitHub

`.github/dependabot.yml` configures version updates only. Turn on Dependabot alerts and
security updates (Settings → Code security) so vulnerable dependencies get PRs without the
7-day cooldown.
