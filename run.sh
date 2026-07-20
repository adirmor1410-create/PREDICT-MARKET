#!/usr/bin/env bash
# Build the frontend (if needed) and start the Darvas Box Scanner on :8000.
set -euo pipefail
cd "$(dirname "$0")"

if [ ! -d frontend/dist ]; then
  echo "Building frontend..."
  (cd frontend && npm install && npm run build)
fi

echo "Starting server on http://localhost:8000  (DATA_PROVIDER=${DATA_PROVIDER:-yfinance})"
exec python3 -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
