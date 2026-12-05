# Launch Alerts routes: install on the Jotaxiom API (Hetzner)

For Hack 1 (review) and Pascal (install). Nothing here touches the recorder, the Oracle server, the daily survival job or `/v1/token`.

## What it adds
A Python package `launch_alerts` next to `launch_risk`, mounted in `build_app()` with one `include_router` line. New **free** routes:

| Route | Data | CoinGecko calls |
|---|---|---|
| `GET /v1/alerts/health` | budget counters, key present yes/no (never the key) | 0 |
| `GET /v1/alerts/migrations?hours=6&limit=50` | tokens that just migrated, block-0 % (our store + creators.sqlite, read only) | 0 |
| `GET /v1/alerts/tokens?mints=a,b,c` (max 25) | our facts + CoinGecko `/tokens/multi/{addrs}?include=top_pools` | 1 per 30 uncached mints, cached 120 s |
| `GET /v1/alerts/ohlcv/{pool}?tf=minute\|hour\|day` | CoinGecko `/pools/{pool}/ohlcv/...` | 1 per pool+tf, cached 300 s |
| `POST /v1/alerts/watchlist` | save/load a watchlist, ed25519 signed message (solders) | 0 |

- Not in the x402 `ROUTES` table, so free. Checked against the real `build_app` with the fake facilitator: `/v1/token` still answers 402, `/v1/alerts/*` answers 200.
- CoinGecko data is only in these free routes, always with an `attribution` field. `/v1/token` is not changed.
- **Shared key, own budget:** at most 30 calls/min and 2000/day by default (`ALERTS_CG_PER_MINUTE`, `ALERTS_CG_PER_DAY`), so the daily survival job (cap 15k/day) keeps its room. Over budget = cached data or "market data unavailable", never a retry loop. A 429 is not retried.
- **Memory:** in-memory cache capped at ~20k small entries (a few MB). One SQLite file `alerts.sqlite` (watchlists, max 20k wallets x 25 mints).
- **Reads only** from the store and `creators.sqlite` (under `store.lock`); never writes to them.

## Install (as user axiom)
```bash
# copy the server/ folder of this repo to the server, e.g. ~/launch-alerts-server, then:
cd ~/launch-alerts-server
python3 -m unittest discover -s tests      # 22 tests, no network, no keys (needs fastapi + solders: use ~/launch-api's venv python)
bash install.sh                            # copies the package, adds the hook, writes a systemd drop-in; no restart
sudo systemctl restart launch-api          # do it in the same restart as pkg_fee
curl -s http://127.0.0.1:8080/v1/alerts/health
```
`install.sh --restart` does the restart itself; `install.sh --uninstall` removes the hook, the package and the drop-in (backup of `paid_api.py` kept as `paid_api.py.bak-alerts`).

### Things Hack 1 should check (I could not see the server)
1. **Hook anchor:** the installer inserts the hook just before the line `    app.state.store = store` in `build_app()`. If pkg_fee changes that line, add these lines by hand instead:
   ```python
   # launch-alerts (free /v1/alerts routes)
   try:
       from launch_alerts.router import make_router
       app.include_router(make_router(store))
   except ImportError as e:
       print(f'launch_alerts not loaded: {e}')
   ```
2. **Key file format:** the drop-in loads `~/launch-api/coingecko.env` with systemd `EnvironmentFile`. That needs plain `COINGECKO_API_KEY=...` lines (no `export`, no quotes issues). Check without printing the key: `grep -c '^COINGECKO_API_KEY=' ~/launch-api/coingecko.env` should print `1`. If the plan is Demo, the file should also hold `COINGECKO_PLAN=demo`.
3. **SURVIVAL_DIR:** the routes read `survival.json` from the same `SURVIVAL_DIR` the `/survival` page uses (for the "day-7 survival by block-0 bucket" context). No change needed if the service already has it.
4. **Caddy:** no change; every path already goes to 127.0.0.1:8080.
