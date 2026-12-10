# Backlog

Tooling and CI ideas set aside for later, mostly from comparing this repo with the CI of
`pawk0/videx` and `pawk0/StreamDL`. Not commitments. Counts were measured in December 2026;
check the code before starting one, as details may have changed.

## Parallel tests

The suite takes about 15 s. StreamDL runs its tests with `pytest-xdist` (`-n auto`). Each test
here gets its own in-memory SQLite engine (`backend/tests/conftest.py`), so it is likely safe.
`backend/app/config.py` reads the environment at import, but `test_config.py` restores the
environment and reloads `config` after each test. Run the suite in random order a few times
(`pytest-randomly`) before turning xdist on by default.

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
- **Coverage grows**: the floor in CI is 95% (99% at the time of writing). Raise it so it
  cannot quietly drop.

## Repository settings to check on GitHub

`.github/dependabot.yml` configures version updates only. Turn on Dependabot alerts and
security updates (Settings → Code security) so vulnerable dependencies get PRs without the
7-day cooldown.
