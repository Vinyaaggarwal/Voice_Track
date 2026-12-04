"""Entry point when the Render root is the repository, not backend/."""

import sys
from pathlib import Path

backend = Path(__file__).resolve().parent.parent / "backend"
if (backend / "main.py").is_file():
    sys.path.insert(0, str(backend))

from main import app  # noqa: E402
