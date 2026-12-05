import os
import sys

import uvicorn

# Add the parent directory (budget_python) to sys.path so 'backend.app' can be found
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

if __name__ == "__main__":
    uvicorn.run(
        "backend.app.main:app",
        host="localhost",
        port=8000,
        reload=True,  # Enable auto-reload during development
    )
