import sys
from pathlib import Path

# Add project root to sys.path so 'backend' package is resolvable
ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from backend.main import app

# Vercel looks for 'app' in api/index.py
