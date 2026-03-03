---
trigger: always_on
---

# Testing Rules

## Running Tests

Always run pytest with the quiet, single-line traceback format to minimize output:

```
pytest -q --tb=line
```

If the run **fails**, re-run with verbose output to get full details before attempting a fix:

```
pytest -v --tb=short
```

Do not use verbose flags on the first run. Only escalate output verbosity after a failure is confirmed.
