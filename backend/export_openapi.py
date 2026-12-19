"""Write the API's OpenAPI schema to a JSON file, from which the frontend generates its client.

Run from the repository root: `uv run python -m backend.export_openapi frontend/openapi.json`. The frontend's
`pnpm generate:api` runs it, then the generator.
"""

import json
import sys
from pathlib import Path

from backend.app.main import app


def export_openapi(path: Path) -> None:
    """Write the schema to `path`, as the app serves it at /openapi.json."""
    path.write_text(json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    export_openapi(Path(sys.argv[1]))
