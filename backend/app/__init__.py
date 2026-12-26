import sys
from pathlib import Path

# Ensure project root (parent of backend) is in sys.path so 'backend.app...' is importable
# regardless of whether the process was started from the workspace root or inside backend/
_backend_dir = Path(__file__).resolve().parent.parent
_project_root = _backend_dir.parent
if str(_project_root) not in sys.path:
    sys.path.insert(0, str(_project_root))
