#!/bin/sh
# Start the dashboard server and open it in the browser (macOS / Linux).
# Run chmod +x dashboard/start-dashboard.sh once if needed.
# The server binds to 127.0.0.1 only. Before starting anything, this
# script checks the health endpoint and compares the directory
# fingerprint: SHA-256 of the real path of this dashboard directory,
# hex, first 16 characters (see dashboard/check-health.js and
# server.js dataDirFingerprint). The same directory reuses a running
# server; a different dashboard on port 8420 is an error, never opened.
cd "$(dirname "$0")"
DASH_DIR="$(pwd -P)"
node check-health.js "$DASH_DIR"
CHECK_CODE=$?
if [ "$CHECK_CODE" -eq 0 ]; then
  echo "Dashboard is already running for this directory."
  if command -v open >/dev/null 2>&1; then
    open http://127.0.0.1:8420/dashboard.html
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open http://127.0.0.1:8420/dashboard.html
  else
    echo "Dashboard running at http://127.0.0.1:8420/dashboard.html"
  fi
  exit 0
fi
if [ "$CHECK_CODE" -eq 2 ]; then
  echo "Port 8420 is already in use by a different dashboard. Stop that dashboard first, or start this one on a different port. This dashboard was not opened." >&2
  exit 1
fi
node server.js &
SERVER_PID=$!
HEALTHY=0
i=1
while [ "$i" -le 20 ]; do
  if node check-health.js "$DASH_DIR" >/dev/null 2>&1; then
    HEALTHY=1
    break
  fi
  sleep 1
  i=$((i + 1))
done
if [ "$HEALTHY" -ne 1 ]; then
  echo "Dashboard did not become healthy within 20 seconds on port 8420." >&2
  echo "Another service may already be using port 8420. Stop it, or check that no other dashboard is running, then try again." >&2
  kill "$SERVER_PID" 2>/dev/null
  exit 1
fi
if command -v open >/dev/null 2>&1; then
  open http://127.0.0.1:8420/dashboard.html
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open http://127.0.0.1:8420/dashboard.html
else
  echo "Dashboard running at http://127.0.0.1:8420/dashboard.html"
fi
wait $SERVER_PID
