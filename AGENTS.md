# AGENTS.md

Guidance for contributors and coding agents working in this repository.

## Backend setup and checks

The backend is Python 3.14 (`.python-version`), managed with [uv](https://docs.astral.sh/uv/).
Install the locked dependencies, dev tools included:

```bash
uv sync --locked
```

`--locked` fails if `uv.lock` no longer matches `pyproject.toml`; after changing dependencies, run
`uv lock` and commit both files. Start the API on `localhost:8000` with `uv run backend/run.py`;
it keeps its data in `budget.db` in the current directory unless `DATABASE_URL` says otherwise
(settings are read from the environment in `backend/app/config.py`).

CI (`.github/workflows/ci.yml`) runs these checks; run them before pushing, as each must pass:

```bash
uv run ruff check
uv run ruff format --check
uv run lint-imports
uv run pyrefly check
uv run pytest --cov
uv run coverage report --fail-under=95
```

`ruff check --fix` and `ruff format` fix most lint and formatting findings. CI also audits
`.github` with zizmor and actionlint. After changing a workflow, run
`uv run zizmor --offline .github`: without a GitHub token, the audits that look up actions on
GitHub fail, and CI runs those anyway.

- **Types**: pyrefly runs its `strict` preset and fails on warnings too, not only on errors.
  Annotate every parameter and return type, tests included (fixtures and test functions alike).
- **Tests**: a warning fails the test that raised it (`filterwarnings = ["error"]`), and an
  `xfail` test that starts passing fails the run. Each test gets its own in-memory SQLite
  database (`backend/tests/conftest.py`). Test behaviour through the API where possible.
- **Coverage**: 95% of `backend/app` is the floor in CI, with branch coverage.

## Frontend setup and checks

The frontend in `frontend/` is a single-page app in React and TypeScript, built with Vite: TanStack
Router (file-based routes in `src/routes`) and TanStack Query, shadcn/ui components on Tailwind,
and forms with React Hook Form and Zod. Its Node.js version is in `.node-version`, and its pnpm
version in the `packageManager` field of `package.json`. In `frontend/`:

```bash
pnpm install
pnpm dev
```

`pnpm dev` serves the app on `localhost:5173` and passes `/api` on to the backend on
`localhost:8000`, so start that too. Signing in depends on it: the refresh token is a
`SameSite=Strict` cookie on `/api/auth`, so in production too the app and the API must be served
from one origin. `pnpm-workspace.yaml` makes pnpm wait a week before it installs a new release, as
Dependabot does, and refuse the install scripts of dependencies that `allowBuilds` there does not
allow.

CI runs these in `frontend/`; each must pass:

```bash
pnpm lint
pnpm format:check
pnpm typecheck
pnpm test:coverage
pnpm build
pnpm test:e2e
```

`pnpm format` and `pnpm lint --fix` fix most findings. `pnpm test:e2e` runs Playwright against a
backend on a new database and a production build of the app, which it starts on ports of their own
(`playwright.config.ts`); install its browser once with `pnpm exec playwright install chromium`,
or point `E2E_CHROMIUM_PATH` at a Chromium already installed (the repo's cloud environment sets
it to the sandbox's).

- **Generated code**: `src/api` is the API client, which `pnpm generate:api` generates from the
  backend's OpenAPI schema (it runs the backend's code through uv), and `src/routeTree.gen.ts` is
  generated from `src/routes` by `pnpm dev` and `pnpm build`. Don't edit either by hand: regenerate
  them after changing the API or the routes, and commit them. CI fails when they are out of date.
- **Types**: TypeScript's strict mode with `noUncheckedIndexedAccess`, and typescript-eslint's
  strictest type-aware rules; a lint warning fails too. TypeScript stays below 6.1 until
  typescript-eslint supports TypeScript 7.
- **Money** is a decimal string in the API (`"1234.50"`) and stays one: don't turn it into a
  `number`. Show it with `formatMoney` and add it up with `sumMoney` (`src/lib/money.ts`), which
  uses big.js in strict mode: it refuses numbers, and its results throw if used as one.
- **Tests**: Vitest and Testing Library, with MSW answering the API's requests (`src/test`). As in
  the backend, a console error or warning fails the test that caused it, and so does a request that
  no handler answers. Test through the whole app (`renderApp`) where possible. `pnpm test` runs
  them; `pnpm test:coverage` also measures coverage, which fails below the floor in
  `vite.config.ts`, and writes a report to `coverage/index.html`.
- **End-to-end tests**: each signs up a new user, who starts with the default categories (see
  `backend/app/crud/users.py`). In CI, a failed test's trace and screenshot are kept in the
  `playwright-report` artifact of the run; locally, run it again with `--trace on`.
- **Imports**: `@/...` is `src/...`. Components from shadcn/ui live in `src/components/ui`;
  `components.json` lets `pnpm dlx shadcn add <component>` add more. The CLI (4.24) imports `cn`
  from an npm package `cn`, which it adds to `package.json`: import it from `@/lib/utils`
  instead, drop the package, and run `pnpm format`.

## Backwards compatibility: not needed (yet)

The app has no deployment and no data that has to survive an upgrade. Until that changes:

- Change the database schema freely. Don't write migrations, startup backfills or code that
  copes with rows in an older shape; recreate the database instead (`create_all` builds it
  from the models).
- Change the API freely: rename or remove endpoints and fields without keeping old names,
  deprecated aliases or fallbacks. Regenerate the frontend's client in the same change
  (`pnpm generate:api`) and fix what its typecheck then reports.
- Don't keep old behaviour behind flags or "legacy" branches; replace it.

Revisit this once real data has to be kept across versions: introduce migrations (e.g.
Alembic) then, and remove this section.

## Backend imports

Import a name from the module that defines it, e.g. `from ..schemas.expense import ExpenseCreate`
or `from ..models.expense import Expense`; packages don't re-export their contents, and ruff keeps
every file's imports sorted. The one package `__init__.py` with content is `models/__init__.py`,
which imports each model module so that SQLAlchemy knows every table and class: add a new model
module there. Which layers may import which is enforced by import-linter (`[tool.importlinter]`
in `pyproject.toml`, run with `uv run lint-imports`).

The layers of `backend.app`, top to bottom, are `main`, `routers`, `dependencies`, `crud`,
`security`, `database`, `models | schemas` and `config | enums | exceptions | utils`. A module
may import only from layers below its own, and modules of one layer (`models` and `schemas`, for
example) must not import each other. The contract is exhaustive: a new module directly under
`backend.app` fails the check until it is given a layer in `pyproject.toml`.

## Commits

Write commit messages as [Conventional Commits](https://www.conventionalcommits.org/):
`type(scope): summary` in the imperative and lower case, with `feat`, `fix`, `refactor`, `test`,
`docs`, `build`, `ci` or `chore` as the type and an optional scope (`fix(tests): ...`). Mark a
breaking API or schema change with `!` (`refactor!: ...`). The body explains why, not what.
