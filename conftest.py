"""Ensure the repository root is importable so `backend.app...` imports resolve
no matter how pytest is invoked (bare `pytest` or `python -m pytest`)."""
import os
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)
