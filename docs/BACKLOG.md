# Backlog

Tooling and CI ideas set aside for later, mostly from comparing this repo with the CI of
`pawk0/videx` and `pawk0/StreamDL`. Not commitments. Counts were measured in December 2026;
check the code before starting one, as details may have changed.

## Broader ruff rules

Both sibling repos select far more rules than ours (`E, W, F, I, B, UP`). StreamDL's set
(`BLE, DTZ, PGH, PLE, RUF, ASYNC, FAST, T10, C4, SIM, RET, PIE, FURB, PERF, FLY, RSE, ISC, LOG,
G, TRY400, TRY401, PT, N, TID, S, PTH`) finds:

- `backend/app`: 15 findings. Root-logger calls (`LOG015`) in `config.py` and `security.py`,
  an f-string log message (`G004`) and `error(..., exc_info=True)` instead of `exception()`
  (`G201`), mutable class defaults (`RUF012`) in `models/base.py` and `schemas/tag.py`, plus a
  few one-offs (`SIM102`, `N805`, `C416`, `RUF022`, `S105`).
- `backend/tests`: `Decimal(1.0)` and similar built from float literals (`RUF032`, 7, in the
  currency tests): worth fixing first in a money app. Also `FURB157` (45, autofixable),
  `PT006` (22), unused unpacked fixtures (`RUF059`, 11) and broad `pytest.raises(ValueError)`
  without `match` (`PT011`, 3).

Leave out `TID252` (237 relative parent imports: the codebase uses them by design) and ignore
`S101`, `S105` and `S106` in `backend/tests/**` (asserts and fixture passwords), as StreamDL does.
Fix the findings first, then extend `select`, so the change does not land red.

## Stricter pyrefly

- `pyrefly check` reports 3 warnings: a deprecated Pydantic property
  (`backend/app/schemas/base.py:45`) and two unneeded `str()` calls
  (`backend/tests/test_shops/test_crud.py:25` and `:78`). Fix them, then set
  `min-severity = "warn"` (as videx does) so new warnings fail CI.
- `pyrefly-baseline.json` holds 189 errors, 188 of them in tests: 136 `missing-argument`
  (`*Update` schemas built without their optional fields, e.g. `CurrencyUpdate`),
  42 `bad-argument-type`, 11 `missing-attribute`. Shrinking it means fixing the schema typing
  or the tests, then
  `uv run pyrefly check --update-baseline`. Pyrefly's `--error-stale-baseline` can keep fixed
  entries from lingering.
- Both siblings use `preset = "strict"`. Here it reports 388 errors; StreamDL relaxes the
  implicit-`Any` family for `tests/**` (unannotated pytest fixtures), which would cut that a
  lot. Revisit after the baseline shrinks.

## AGENTS.md

StreamDL's `AGENTS.md` tells contributors and coding agents how to work in the repo. This repo
has neither it nor a README. Cover: `uv sync --locked`; the lint, type, import and test commands
CI runs (`.github/workflows/ci.yml`); regenerating the pyrefly baseline; the layering in
`[tool.importlinter]`; Conventional Commits (`feat`, `fix`, `refactor`, `test`, `build`, `ci`, ...),
which the history already follows.

## Parallel tests

The suite takes about 70 s. StreamDL runs its tests with `pytest-xdist` (`-n auto`). Each test
here gets its own in-memory SQLite engine (`backend/tests/conftest.py`), so it is likely safe,
but check for shared module state (`backend/app/config.py` reads the environment at import)
before turning it on by default.

## Revisit when the project changes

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
- **Coverage grows**: the floor in CI is 95% (98% at the time of writing). Raise it so it
  cannot quietly drop.

## Repository settings to check on GitHub

- The API listed no workflows and no runs for this repo before `ci.yml` was added. Check that
  Actions is enabled (Settings → Actions → General).
- `.github/dependabot.yml` configures version updates only. Turn on Dependabot alerts and
  security updates (Settings → Code security) so vulnerable dependencies get PRs without the
  7-day cooldown.
