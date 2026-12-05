from pathlib import Path

import uvicorn

# Repository root, so that the 'backend.app' package is importable however this script is started.
REPO_ROOT = Path(__file__).resolve().parent.parent

if __name__ == "__main__":
    uvicorn.run(
        "backend.app.main:app",
        app_dir=str(REPO_ROOT),
        host="localhost",
        port=8000,
        reload=True,  # Enable auto-reload during development
    )
