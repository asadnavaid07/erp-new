import sys
import os
from pathlib import Path

# Add erp-backend to Python sys.path so modules like app.main, app.models, etc. resolve cleanly
root_dir = Path(__file__).resolve().parent.parent
backend_dir = root_dir / "erp-backend"
if str(backend_dir) not in sys.path:
    sys.path.insert(0, str(backend_dir))

# Import the FastAPI application
from app.main import app
