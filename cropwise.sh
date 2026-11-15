#!/usr/bin/env bash
# CropWise development helper for Linux and macOS; run from any directory.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"
help() {
  cat <<'END_HELP'
CropWise — Linux
  ./cropwise.sh setup       Install Python + npm dependencies, create private .env from template
  ./cropwise.sh backend     FastAPI at http://127.0.0.1:8000
  ./cropwise.sh frontend    React/Vite at http://localhost:5173 (second terminal)
  ./cropwise.sh build       Build React for FastAPI at port 8000
  ./cropwise.sh check       Check configured optional services (does not display keys)
  ./cropwise.sh test-khaya  Test actual translation and speech (uses Khaya quota)
  ./cropwise.sh test        Run Python tests
END_HELP
}
case "${1:-help}" in
  setup)
    command -v python3 >/dev/null || { echo 'Install python3 and python3-venv first.' >&2; exit 1; }
    command -v npm >/dev/null || { echo 'Install Node.js 20+ and npm first.' >&2; exit 1; }
    if [[ ! -x .venv/bin/python ]]; then
      python3 -m venv .venv || { echo 'Install python3-venv for your distribution.' >&2; exit 1; }
    fi
    .venv/bin/python -m pip install -r requirements.txt
    (cd web && npm install)
    if [[ ! -f .env ]]; then cp .env.example .env; chmod 600 .env; echo 'Private .env created. Keys can be added later.'; fi
    echo 'Setup done. Use two terminals: ./cropwise.sh backend AND ./cropwise.sh frontend'
    ;;
  backend)
    [[ -x .venv/bin/python ]] || { echo 'Run ./cropwise.sh setup first.' >&2; exit 1; }
    port="${CROPWISE_PORT:-8000}"
    # A second backend often remains running after a development session.
    # Do not kill unknown processes or silently move port 8000; Vite proxies to it.
    if command -v ss >/dev/null 2>&1 && ss -ltn "( sport = :$port )" 2>/dev/null | grep -Eq "LISTEN"; then
      echo "Cannot start CropWise: port $port is already in use." >&2
      echo "Open http://127.0.0.1:$port/api/health to see if CropWise is already running." >&2
      echo "Inspect the listener: ss -ltnp '( sport = :$port )'  (or: sudo lsof -iTCP:$port -sTCP:LISTEN)" >&2
      echo "Stop the previous server with Ctrl+C, or terminate only the process you recognize." >&2
      exit 1
    fi
    exec .venv/bin/python -m uvicorn backend.main:app --reload --host "${CROPWISE_HOST:-127.0.0.1}" --port "$port"
    ;;
  frontend)
    command -v npm >/dev/null || { echo 'Install Node.js/npm first.' >&2; exit 1; }
    [[ -d web/node_modules ]] || { echo 'Run ./cropwise.sh setup first.' >&2; exit 1; }
    cd web
    exec npm run dev
    ;;
  build)
    command -v npm >/dev/null || { echo 'Install Node.js/npm first.' >&2; exit 1; }
    cd web
    [[ -d node_modules ]] || npm install
    exec npm run build
    ;;
  check) exec "$([[ -x .venv/bin/python ]] && echo .venv/bin/python || echo python3)" tools/check_setup.py ;;
  test-khaya) exec "$([[ -x .venv/bin/python ]] && echo .venv/bin/python || echo python3)" tools/test_khaya_connection.py ;;
  test) exec "$([[ -x .venv/bin/python ]] && echo .venv/bin/python || echo python3)" -m pytest -q ;;
  help|-h|--help) help ;;
  *) echo "Unknown command: $1" >&2; help; exit 2 ;;
esac
