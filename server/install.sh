#!/usr/bin/env bash
# Installs the Launch Alerts routes (/v1/alerts/*) into the existing Jotaxiom launch API on the API server.
# Run as user axiom from the folder that holds this script:
#   bash install.sh --check      pre-install checks only, changes nothing
#   bash install.sh              checks + install, no restart (goes live at the next restart)
#   bash install.sh --restart    checks + install + one restart, verified; automatic rollback if the API does not come back
#   bash install.sh --uninstall  remove the hook, the package and the drop-in (alerts.sqlite kept); no restart
# Idempotent: running it twice changes nothing the second time. It never reads or prints the CoinGecko key.
set -euo pipefail
APP="${APP:-$HOME/launch-api}"
HERE="$(cd "$(dirname "$0")" && pwd)"
PAID="$APP/launch_risk/paid_api.py"
DROPIN="${DROPIN:-/etc/systemd/system/launch-api.service.d/launch-alerts.conf}"
DAILY_LOCK="${DAILY_LOCK:-/tmp/survival_daily.lock}"
HEALTH="${HEALTH:-http://127.0.0.1:8080/health}"
MARK='# launch-alerts (free /v1/alerts routes)'
MODE="${1:-}"

[ -f "$PAID" ] || { echo "not found: $PAID"; exit 1; }

uninstall() {
  python3 - "$PAID" "$MARK" <<'PY'
import sys; p, mark = sys.argv[1], sys.argv[2]; s = open(p).read()
i = s.find('    ' + mark)
if i >= 0:
    j = s.index('    app.state.store = store', i); open(p, 'w').write(s[:i] + s[j:]); print('paid_api.py: hook removed')
else:
    print('paid_api.py: no hook')
PY
  rm -rf "$APP/launch_alerts"; sudo rm -f "$DROPIN"; sudo systemctl daemon-reload
}

healthy() {   # service active AND /health answers, retried for ~15 s
  for _ in $(seq 1 15); do
    if systemctl is-active --quiet launch-api && curl -fsS -m 3 "$HEALTH" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

if [ "$MODE" = "--uninstall" ]; then
  uninstall; echo "uninstalled (alerts.sqlite kept). Restart with: sudo systemctl restart launch-api"; exit 0
fi

# ---------------------------------------------------------------- pre-install checks (read only)
echo "== pre-install checks"
KEYS=$(grep -c '^COINGECKO_API_KEY=' "$APP/coingecko.env" 2>/dev/null || true)
echo "COINGECKO_API_KEY= lines in coingecko.env: ${KEYS:-0} (must be 1)"
if [ "${KEYS:-0}" != "1" ]; then
  echo "STOP: coingecko.env is not in plain KEY=value form (maybe 'export'). Do not edit the key file: tell Jean."; exit 1
fi
echo "service SURVIVAL_DIR: $(systemctl show -p Environment launch-api | grep -o 'SURVIVAL_DIR=[^ ]*' || echo 'not set (uses survival_data in the working dir)')"
df -h / | tail -1 | awk '{print "disk /: " $5 " used, " $4 " free"}'
free -m | awk '/^Mem:/ {print "memory: " $3 " MB used, " $7 " MB available"}'
ANCHORS=$(grep -c '^    app.state.store = store$' "$PAID" || true)
grep -q "$MARK" "$PAID" && echo "hook: already installed" || echo "hook anchor lines: $ANCHORS (must be 1)"
if ! grep -q "$MARK" "$PAID" && [ "$ANCHORS" != "1" ]; then echo "STOP: anchor not found exactly once; see INSTALL.md"; exit 1; fi
if [ -e "$DAILY_LOCK" ] && ! flock -n "$DAILY_LOCK" true; then
  echo "STOP: the daily survival job is running ($DAILY_LOCK is held). Try again when it is done."; exit 1
fi
echo "daily job: not running"
[ "$MODE" = "--check" ] && { echo "checks OK, nothing changed"; exit 0; }

# ---------------------------------------------------------------- install
# 1) the package, next to launch_risk
rm -rf "$APP/launch_alerts.new"; cp -r "$HERE/launch_alerts" "$APP/launch_alerts.new"
find "$APP/launch_alerts.new" -name '__pycache__' -prune -exec rm -rf {} +
rm -rf "$APP/launch_alerts"; mv "$APP/launch_alerts.new" "$APP/launch_alerts"
echo "package copied to $APP/launch_alerts"

# 2) one hook in build_app(), just before 'app.state.store = store' (backup kept as paid_api.py.bak-alerts).
#    It catches ANY error: a problem in launch_alerts must never take /survival, /stats or /v1/token down.
python3 - "$PAID" "$MARK" <<'PY'
import shutil, sys; p, mark = sys.argv[1], sys.argv[2]; s = open(p).read()
if mark in s: print('paid_api.py: hook already there'); sys.exit(0)
anchor = '    app.state.store = store\n'
if s.count(anchor) != 1: sys.exit('paid_api.py: anchor line not found exactly once; add the hook by hand (see INSTALL.md)')
hook = ('    ' + mark + '\n'
        '    try:\n'
        '        from launch_alerts.router import make_router\n'
        '        app.include_router(make_router(store))\n'
        '    except Exception as e:\n'
        "        print(f'launch_alerts not loaded: {type(e).__name__}: {e}')\n")
shutil.copy(p, p + '.bak-alerts'); open(p, 'w').write(s.replace(anchor, hook + anchor)); print('paid_api.py: hook added')
PY

# 3) the service gets the CoinGecko key file (already used by the daily job) and a database path for watchlists
sudo mkdir -p "$(dirname "$DROPIN")"
sudo tee "$DROPIN" >/dev/null <<EOF
[Service]
EnvironmentFile=-$APP/coingecko.env
Environment=ALERTS_DB=$APP/alerts.sqlite
Environment=ALERTS_CG_PER_MINUTE=30
Environment=ALERTS_CG_PER_DAY=2000
EOF
sudo systemctl daemon-reload
echo "systemd drop-in written: $DROPIN"

# 4) quick import check with the service's python
PY="$(systemctl show -p ExecStart launch-api | grep -o '/[^ ;]*/python[0-9.]*' | head -1 || true)"
[ -n "$PY" ] || PY="$APP/.venv/bin/python"; [ -x "$PY" ] || PY=python3
if ! (cd "$APP" && "$PY" -c 'import launch_alerts.router; print("import OK with", __import__("sys").executable)'); then
  echo "import failed: rolling back"; uninstall; echo "FAILED (nothing restarted, API unchanged)"; exit 1
fi

if [ "$MODE" = "--restart" ]; then
  sudo systemctl restart launch-api
  if healthy && curl -fsS -m 5 "${HEALTH%/health}/v1/alerts/health" >/dev/null 2>&1; then
    echo "launch-api restarted, /health OK, /v1/alerts live:"; curl -fsS -m 5 "${HEALTH%/health}/v1/alerts/health"; echo
    echo "paid_api.py sha256 (send to Jean for Hack 1): $(sha256sum "$PAID" | cut -c1-16)"
  else
    echo "API not healthy after restart (or /v1/alerts missing): rolling back"
    journalctl -u launch-api -n 20 --no-pager 2>/dev/null | grep -i -E 'launch_alerts|error|traceback' || true
    uninstall; sudo systemctl restart launch-api
    if healthy; then echo "FAILED: rolled back, API is back as before"; else echo "FAILED: rolled back but /health still not OK: check 'journalctl -u launch-api'"; fi
    exit 1
  fi
else
  echo "installed. It goes live at the next restart: sudo systemctl restart launch-api  (or run: bash install.sh --restart)"
fi
