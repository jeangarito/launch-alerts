"""Small CoinGecko onchain client for the Launch Alerts routes.

The key stays on the server: it is read from the environment (COINGECKO_API_KEY) and never printed, logged or returned.
The phone app never talks to CoinGecko directly.

Built to share one key with the daily Launch Survival job without starving it:
  - a per-minute and a per-day call budget (ALERTS_CG_PER_MINUTE, ALERTS_CG_PER_DAY); over budget = no call, cached data or 503
  - an in-memory TTL cache per token / pool, so many phones asking for the same token cost one call
  - short timeouts and at most one quick retry: a phone request never waits long
No workaround of CoinGecko's own rate limits: a 429 is respected, never retried in a loop.
"""
import json, os, threading, time, urllib.error, urllib.parse, urllib.request

PLANS = {'pro': ('https://pro-api.coingecko.com/api/v3/onchain/networks/solana', 'x-cg-pro-api-key'),
         'demo': ('https://api.coingecko.com/api/v3/onchain/networks/solana', 'x-cg-demo-api-key')}
ATTRIBUTION = 'Data provided by CoinGecko (https://www.coingecko.com/en/api)'
MULTI_MAX = 30                       # CoinGecko /tokens/multi accepts up to 30 addresses per call
TF = {'minute': ('minute', 5, 72),   # 5-minute candles, last 6 hours
      'hour': ('hour', 1, 48),       # hourly candles, last 2 days
      'day': ('day', 1, 30)}         # daily candles, last 30 days


class Unavailable(Exception):
    """No CoinGecko answer right now (no key, budget used up, rate limited, timeout or server error)."""


class CoinGecko:
    def __init__(self, key=None, plan=None, per_minute=None, per_day=None, opener=None, clock=time.time):
        self.key = key if key is not None else os.environ.get('COINGECKO_API_KEY', '')
        plan = (plan or os.environ.get('COINGECKO_PLAN') or 'pro').strip().lower()
        self.base, self.header = PLANS.get(plan, PLANS['pro'])   # unknown value: fall back to 'pro', never crash the API at startup
        self.per_minute = int(per_minute or os.environ.get('ALERTS_CG_PER_MINUTE', 30))
        self.per_day = int(per_day or os.environ.get('ALERTS_CG_PER_DAY', 2000))
        self.opener, self.clock = opener or urllib.request.urlopen, clock
        self.lock = threading.Lock()
        self._minute, self._day = [], (None, 0)   # call times in the last 60 s; (UTC day, calls that day)
        self._cache = {}                          # key -> (expires_at, value)
        self.token_ttl = int(os.environ.get('ALERTS_TOKEN_TTL', 120))
        self.ohlcv_ttl = int(os.environ.get('ALERTS_OHLCV_TTL', 300))
        self.missing_ttl = 600                    # CoinGecko does not know the token/pool yet: ask again in 10 min

    # ------------------------------------------------------------ budget and HTTP

    def usage(self):
        with self.lock:
            now = self.clock(); day = time.strftime('%Y-%m-%d', time.gmtime(now))
            return {'key_configured': bool(self.key), 'calls_last_minute': sum(1 for t in self._minute if t > now - 60),
                    'calls_today': self._day[1] if self._day[0] == day else 0,
                    'per_minute_budget': self.per_minute, 'per_day_budget': self.per_day}

    def _take(self):
        with self.lock:
            now = self.clock(); day = time.strftime('%Y-%m-%d', time.gmtime(now))
            self._minute = [t for t in self._minute if t > now - 60]
            if self._day[0] != day: self._day = (day, 0)
            if len(self._minute) >= self.per_minute or self._day[1] >= self.per_day: return False
            self._minute.append(now); self._day = (day, self._day[1] + 1)
            return True

    def _get(self, path):
        if not self.key: raise Unavailable('no CoinGecko key configured on the server')
        for attempt in range(2):
            if not self._take(): raise Unavailable('CoinGecko call budget reached, try again later')
            req = urllib.request.Request(self.base + path, headers={self.header: self.key, 'accept': 'application/json'})
            try:
                with self.opener(req, timeout=8) as r: return json.load(r)
            except urllib.error.HTTPError as e:
                if e.code == 404: return None
                if e.code == 429: raise Unavailable('CoinGecko rate limit, try again later')
                if e.code >= 500 and attempt == 0: time.sleep(1); continue
                raise Unavailable(f'CoinGecko answered {e.code}')
            except (urllib.error.URLError, TimeoutError, ConnectionError, json.JSONDecodeError):
                if attempt == 0: continue
                raise Unavailable('CoinGecko did not answer in time')
        raise Unavailable('CoinGecko did not answer')

    def _cached(self, key):
        with self.lock:
            hit = self._cache.get(key)
            if hit and hit[0] > self.clock(): return True, hit[1]
            return False, None

    def _store(self, key, value, ttl):
        with self.lock:
            if len(self._cache) > 20000:   # memory guard on a 1 GB server: drop expired entries, then the oldest
                now = self.clock()
                for k in [k for k, v in self._cache.items() if v[0] <= now]: del self._cache[k]
                while len(self._cache) > 15000: del self._cache[next(iter(self._cache))]
            self._cache[key] = (self.clock() + ttl, value)

    # ------------------------------------------------------------ public calls

    def tokens(self, mints):
        """{mint: market dict or None (CoinGecko does not know it)} for up to MULTI_MAX mints. Cached per mint.
        Mints that could not be fetched (budget, error) are left out, so the caller can say 'market data unavailable'."""
        out, need = {}, []
        for m in dict.fromkeys(mints):
            hit, v = self._cached(('token', m))
            if hit: out[m] = v
            else: need.append(m)
        for i in range(0, len(need), MULTI_MAX):
            chunk = need[i:i + MULTI_MAX]
            try:
                js = self._get('/tokens/multi/' + ','.join(urllib.parse.quote(m, safe='') for m in chunk) + '?include=top_pools')
            except Unavailable:
                if not out and i == 0: raise
                break
            got = parse_tokens(js)
            for m in chunk:
                v = got.get(m)
                self._store(('token', m), v, self.token_ttl if v else self.missing_ttl)
                out[m] = v
        return out

    def ohlcv(self, pool, tf='hour'):
        timeframe, aggregate, limit = TF[tf]
        hit, v = self._cached(('ohlcv', pool, tf))
        if hit: return v
        js = self._get(f'/pools/{urllib.parse.quote(pool, safe="")}/ohlcv/{timeframe}?aggregate={aggregate}&limit={limit}&currency=usd')
        v = parse_ohlcv(js)
        self._store(('ohlcv', pool, tf), v, self.ohlcv_ttl if v is not None else self.missing_ttl)
        return v


# ------------------------------------------------------------ response parsing (pure functions, tested without network)

def _f(x):
    try: return None if x is None else float(x)
    except (TypeError, ValueError): return None


def _rel_id(obj, name):
    d = ((obj.get('relationships') or {}).get(name) or {}).get('data')
    return d.get('id') if isinstance(d, dict) else None


def _pool(p):
    a = p.get('attributes') or {}
    vol = a.get('volume_usd') or {}; chg = a.get('price_change_percentage') or {}; tx = a.get('transactions') or {}
    h24 = tx.get('h24') or {}; h1 = tx.get('h1') or {}
    return {'address': a.get('address'), 'name': a.get('name'), 'dex': _rel_id(p, 'dex'), 'created': a.get('pool_created_at'),
            'price_usd': _f(a.get('base_token_price_usd')), 'liquidity_usd': _f(a.get('reserve_in_usd')),
            'volume_usd': {k: _f(vol.get(k)) for k in ('m5', 'h1', 'h6', 'h24')},
            'price_change_pct': {k: _f(chg.get(k)) for k in ('m5', 'h1', 'h6', 'h24')},
            'trades_h1': (h1.get('buys') or 0) + (h1.get('sells') or 0) if h1 else None,
            'trades_h24': (h24.get('buys') or 0) + (h24.get('sells') or 0) if h24 else None,
            'buyers_h24': h24.get('buyers'), 'sellers_h24': h24.get('sellers')}


def parse_tokens(js):
    """CoinGecko /tokens/multi?include=top_pools -> {mint: {...token, pools: [...], main_pool, migrated_pool}}."""
    pools = {p.get('id'): _pool(p) for p in (js or {}).get('included') or [] if p.get('type') == 'pool'}
    out = {}
    for t in (js or {}).get('data') or []:
        a = t.get('attributes') or {}; mint = a.get('address')
        if not mint: continue
        tp = ((t.get('relationships') or {}).get('top_pools') or {}).get('data') or []
        ps = [pools[x['id']] for x in tp if isinstance(x, dict) and x.get('id') in pools]
        swap = sorted((p for p in ps if p['dex'] == 'pumpswap'), key=lambda p: -(p['liquidity_usd'] or 0))
        main = sorted(ps, key=lambda p: -((p['volume_usd'] or {}).get('h24') or 0))
        out[mint] = {'name': a.get('name'), 'symbol': a.get('symbol'), 'image_url': a.get('image_url') if a.get('image_url') not in ('missing.png', '') else None,
                     'price_usd': _f(a.get('price_usd')), 'fdv_usd': _f(a.get('fdv_usd')), 'market_cap_usd': _f(a.get('market_cap_usd')),
                     'liquidity_usd': _f(a.get('total_reserve_in_usd')), 'volume_usd_h24': _f((a.get('volume_usd') or {}).get('h24')),
                     'pools': ps, 'main_pool': main[0] if main else None, 'pumpswap_pool': swap[0] if swap else None}
    return out


def parse_ohlcv(js):
    """CoinGecko pool OHLCV -> [[unix_ts, open, high, low, close, volume_usd], ...] oldest first, or None if the pool is unknown."""
    if js is None: return None
    rows = (((js or {}).get('data') or {}).get('attributes') or {}).get('ohlcv_list') or []
    return sorted([[int(r[0])] + [_f(x) for x in r[1:6]] for r in rows if len(r) >= 6], key=lambda r: r[0])
