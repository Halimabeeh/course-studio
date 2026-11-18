#!/usr/bin/env bash
set -euo pipefail
STUDIO_ROOT="$(cd "$(dirname "$0")" && pwd)"
if [[ ! -x "$STUDIO_ROOT/backend/.venv/bin/python" ]]; then
  echo 'Create the backend virtual environment first. See README.md.'
  exit 1
fi
if [[ ! -d "$STUDIO_ROOT/frontend/node_modules" ]]; then
  echo 'Run npm ci inside frontend first. See README.md.'
  exit 1
fi
"$STUDIO_ROOT/backend/.venv/bin/python" - <<'PY'
import socket
for port in (8000, 3000):
    with socket.socket() as sock:
        if sock.connect_ex(('127.0.0.1', port)) == 0:
            raise SystemExit(f'Port {port} is already in use. Stop the existing server before running this launcher.')
PY
cd "$STUDIO_ROOT/backend"
.venv/bin/python -m uvicorn app.main:app --host 127.0.0.1 --port 8000 &
STUDIO_BACKEND_PID=$!
cd "$STUDIO_ROOT/frontend"
NEXT_TELEMETRY_DISABLED=1 node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 &
STUDIO_FRONTEND_PID=$!
cleanup() {
  pkill -P "$STUDIO_FRONTEND_PID" 2>/dev/null || true
  kill "$STUDIO_BACKEND_PID" "$STUDIO_FRONTEND_PID" 2>/dev/null || true
}
trap cleanup EXIT INT TERM
printf '\nCourse Studio: http://127.0.0.1:3000\nAPI docs: http://127.0.0.1:8000/docs\nKeep this terminal open. Press Ctrl+C to stop both servers.\n\n'
wait
