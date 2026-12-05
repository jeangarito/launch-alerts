#!/usr/bin/env bash
# Installs the Launch Alerts routes (/v1/alerts/*) into the existing Jotaxiom launch API on the Hetzner server.
# Run as user axiom from the folder that holds this script:   bash install.sh            (install, no restart)
#                                                             bash install.sh --restart  (install + restart launch-api once)
#                                                             bash install.sh --uninstall
# Idempotent: running it twice changes nothing the second time. It never reads or prints the CoinGecko key.
set -euo pipefail
APP="${APP:-$HOME/launch-api}"
HERE="$(cd "$(dirname "$0")" && pwd)"
DROPIN=/etc/systemd/system/launch-api.service.d/launch-alerts.conf
MARK='# launch-alerts (free /v1/alerts routes)'

[ -f "$APP/launch_risk/paid_api.py" ] || { echo "not found: $APP/launch_risk/paid_api.py"; exit 1; }

if [ "${1:-}" = "--uninstall" ]; then
  python3 - "$APP/launch_risk/paid_api.py" "$MARK" <<'PY'
import sys; p, mark = sys.argv[1], sys.argv[2]; s = open(p).read()
i = s.find('    ' + mark)
if i >= 0:
    j = s.index('    app.state.store = store', i); open(p, 'w').write(s[:i] + s[j:]); print('paid_api.py: hook removed')
PY
  rm -rf "$APP/launch_alerts"; sudo rm -f "$DROPIN"; sudo systemctl daemon-reload
  echo "uninstalled (alerts.sqlite kept). Restart with: sudo systemctl restart launch-api"; exit 0
fi

# 1) the package, next to launch_risk
rm -rf "$APP/launch_alerts.new"; cp -r "$HERE/launch_alerts" "$APP/launch_alerts.new"
find "$APP/launch_alerts.new" -name '__pycache__' -prune -exec rm -rf {} +
rm -rf "$APP/launch_alerts"; mv "$APP/launch_alerts.new" "$APP/launch_alerts"
echo "package copied to $APP/launch_alerts"

# 2) one hook in build_app(), just before 'app.state.store = store' (backup kept as paid_api.py.bak-alerts)
python3 - "$APP/launch_risk/paid_api.py" "$MARK" <<'PY'
import shutil, sys; p, mark = sys.argv[1], sys.argv[2]; s = open(p).read()
if mark in s: print('paid_api.py: hook already there'); sys.exit(0)
anchor = '    app.state.store = store\n'
if s.count(anchor) != 1: sys.exit('paid_api.py: anchor line not found exactly once; add the hook by hand (see INSTALL.md)')
hook = ('    ' + mark + '\n'
        '    try:\n'
        '        from launch_alerts.router import make_router\n'
        '        app.include_router(make_router(store))\n'
        '    except ImportError as e:\n'
        "        print(f'launch_alerts not loaded: {e}')\n")
shutil.copy(p, p + '.bak-alerts'); open(p, 'w').write(s.replace(anchor, hook + anchor)); print('paid_api.py: hook added')
PY

# 3) the service gets the CoinGecko key file (already used by the daily job) and a database path for watchlists
[ -f "$APP/coingecko.env" ] || echo "WARNING: $APP/coingecko.env not found: /v1/alerts/tokens will answer 'no CoinGecko key configured'"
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
PY="$(systemctl show -p ExecStart launch-api | grep -o '/[^ ]*/python[0-9.]*' | head -1 || true)"
[ -n "$PY" ] || PY="$APP/.venv/bin/python"; [ -x "$PY" ] || PY=python3
(cd "$APP" && "$PY" -c 'import launch_alerts.router; print("import OK")')

if [ "${1:-}" = "--restart" ]; then
  sudo systemctl restart launch-api; sleep 3
  curl -fsS http://127.0.0.1:8080/v1/alerts/health && echo && echo "launch-api restarted, /v1/alerts is live"
else
  echo "installed. It goes live at the next restart: sudo systemctl restart launch-api"
fi
