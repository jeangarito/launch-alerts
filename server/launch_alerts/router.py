"""Free routes for the Launch Alerts phone app, mounted on the existing Jotaxiom API (FastAPI) with one line:

    from launch_alerts.router import make_router
    app.include_router(make_router(store))

All routes are free (they are not in the x402 ROUTES table) and live under /v1/alerts. CoinGecko data appears only here and on the
other free routes, never in the paid /v1/token. Every response that carries CoinGecko data has an 'attribution' field.

  GET  /v1/alerts/health                  budget and data status (no secrets)
  GET  /v1/alerts/migrations?hours=&limit= tokens that just migrated to PumpSwap, with our block-0 facts (our data only)
  GET  /v1/alerts/tokens?mints=a,b,c      our facts + CoinGecko onchain market data (top pools, volume, liquidity) for up to 25 tokens
  GET  /v1/alerts/ohlcv/{pool}?tf=        CoinGecko pool candles (minute = 5 min x 72, hour x 48, day x 30)
  POST /v1/alerts/watchlist               save/load a watchlist with a message signed by the wallet

Env: COINGECKO_API_KEY (never printed), COINGECKO_PLAN (pro|demo), ALERTS_CG_PER_MINUTE (30), ALERTS_CG_PER_DAY (2000),
     ALERTS_DB (alerts.sqlite), SURVIVAL_DIR (same as the /survival page).
"""
import os, re, threading, time
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from .coingecko import ATTRIBUTION, TF, CoinGecko, Unavailable
from .facts import Survival, recent_migrations, token_facts
from .watchlist import Rejected, Watchlists

MINT_RX = re.compile(r'^[1-9A-HJ-NP-Za-km-z]{32,44}$')
MAX_MINTS = 25
HOUR_STEPS = (1, 3, 6, 12, 24, 48)   # /migrations windows; any 'hours' is rounded up to one of these, so few distinct queries
MIGRATIONS_TTL = 45                  # seconds: one creators.sqlite query (made under the live store's lock) serves every phone


class SignedMessage(BaseModel):
    message: str = Field(max_length=2000)
    signature: str = Field(max_length=100)


def make_router(store, cg=None, watchlists=None, survival_path=None):
    cg = cg or CoinGecko()
    wl = watchlists or Watchlists(os.environ.get('ALERTS_DB', 'alerts.sqlite'))
    surv = Survival(survival_path or os.path.join(os.environ.get('SURVIVAL_DIR', 'survival_data'), 'survival.json'))
    r = APIRouter(prefix='/v1/alerts', tags=['Launch Alerts (free)'])

    @r.get('/health')
    def health():
        return {'ok': True, 'coingecko': cg.usage(), 'survival_context': surv.context() is not None}

    mig_cache, mig_lock = {}, threading.Lock()

    @r.get('/migrations')
    def migrations(hours: float = 6, limit: int = 50):
        """Free: pump.fun tokens that migrated to PumpSwap recently (our recorder), with block-0 buying. No CoinGecko data.
        Cached MIGRATIONS_TTL s per window: the creators.sqlite query runs under the live listener's lock, so it must stay rare."""
        h = next((x for x in HOUR_STEPS if x >= hours), HOUR_STEPS[-1])
        with mig_lock:                                    # concurrent requests wait for one query instead of each running it
            hit = mig_cache.get(h)
            if not hit or hit[0] <= time.time():
                hit = (time.time() + MIGRATIONS_TTL, recent_migrations(store, h, 100))
                mig_cache[h] = hit
        return {'tokens': hit[1][:max(1, min(limit, 100))], 'hours': h, 'context': surv.context()}

    @r.get('/tokens')
    def tokens(mints: str = Query(..., max_length=MAX_MINTS * 45)):
        """Free: for each mint, our launch facts and CoinGecko onchain market data (pools, USD volume, liquidity, price change)."""
        ms = list(dict.fromkeys(m.strip() for m in mints.split(',') if m.strip()))
        if not ms or len(ms) > MAX_MINTS: raise HTTPException(400, f'give 1 to {MAX_MINTS} mints, comma separated')
        bad = [m for m in ms if not MINT_RX.match(m)]
        if bad: raise HTTPException(400, f'invalid mint address: {bad[0][:50]}')
        facts = token_facts(store, ms)
        try: market, err = cg.tokens(ms), None
        except Unavailable as e: market, err = {}, str(e)
        out = [{'mint': m, 'ours': facts.get(m), 'market': market.get(m),
                'market_status': 'ok' if market.get(m) else ('not_listed' if m in market else 'unavailable')} for m in ms]
        return {'tokens': out, 'context': surv.context(), 'market_error': err, 'attribution': ATTRIBUTION}

    @r.get('/ohlcv/{pool}')
    def ohlcv(pool: str, tf: str = 'hour'):
        """Free: candles of one pool from CoinGecko, oldest first: [unix_ts, open, high, low, close, volume_usd]."""
        if not MINT_RX.match(pool): raise HTTPException(400, 'invalid pool address')
        if tf not in TF: raise HTTPException(400, 'tf must be minute, hour or day')
        try: rows = cg.ohlcv(pool, tf)
        except Unavailable as e: raise HTTPException(503, str(e))
        if rows is None: raise HTTPException(404, 'pool not found on CoinGecko')
        return {'pool': pool, 'tf': tf, 'candles': rows, 'attribution': ATTRIBUTION}

    @r.post('/watchlist')
    def watchlist(body: SignedMessage):
        """Free: save or load the watchlist of a wallet. The message must be signed by that wallet (see watchlist.py)."""
        try: return wl.handle(body.message, body.signature)
        except Rejected as e: raise HTTPException(400, str(e))

    return r
