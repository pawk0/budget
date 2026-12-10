# AGENTS.md

Guidance for contributors and coding agents working in this repository.

## Backwards compatibility: not needed (yet)

The app has no deployment and no data that has to survive an upgrade, and the frontend has no
code yet. Until that changes:

- Change the database schema freely. Don't write migrations, startup backfills or code that
  copes with rows in an older shape; recreate the database instead (`create_all` builds it
  from the models).
- Change the API freely: rename or remove endpoints and fields without keeping old names,
  deprecated aliases or fallbacks.
- Don't keep old behaviour behind flags or "legacy" branches; replace it.

Revisit this once real data has to be kept across versions: introduce migrations (e.g.
Alembic) then, and remove this section.

## Imports

Import a name from the module that defines it, e.g. `from ..schemas.expense import ExpenseCreate`
or `from ..models.expense import Expense`; packages don't re-export their contents, and ruff keeps
every file's imports sorted. The one package `__init__.py` with content is `models/__init__.py`,
which imports each model module so that SQLAlchemy knows every table and class: add a new model
module there. Which layers may import which is enforced by import-linter (`[tool.importlinter]`
in `pyproject.toml`, run with `uv run lint-imports`).
