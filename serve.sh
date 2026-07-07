#!/usr/bin/env bash
# Launch Ultimate Aptitude on a local server and open it in the browser.
# Uses server.py (NOT `python3 -m http.server`) so that finished tests POST to
# /api/log and auto-sync into practice-log.md. The plain static server has no
# /api/log endpoint, so results would stay stuck in browser localStorage.
set -e
cd "$(dirname "$0")"
PORT="${1:-8137}"
echo "🧠 Ultimate Aptitude running at http://localhost:$PORT  (results sync to practice-log.md)"
echo "   Press Ctrl+C to stop."
# open browser (macOS / Linux) once the server is up
( sleep 1; (command -v open >/dev/null && open "http://localhost:$PORT") || (command -v xdg-open >/dev/null && xdg-open "http://localhost:$PORT") ) >/dev/null 2>&1 &
python3 server.py "$PORT"
