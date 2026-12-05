"""Our own facts about a pump.fun token, read from the API's live store (last 3 hours in memory) and its creator database
(one row per token, kept 30 days, written 20 minutes after creation). No CoinGecko data here.

Block-0 rule (same as the creator database used by /v1/token): share of the supply bought by wallets other than the creator in the
slot of the first trade, when that first trade came within 5 s of the creation. Creation seen but first trade later = 0 (no block-0
buying). Creation not seen by the recorder = unknown (None), never a misleading 0.
"""
import json, os, time

try:
    from launch_risk.features import SUPPLY, block0_bucket       # on the API server, reuse the exact same definitions
except ImportError:                                            # standalone (tests, this repo)
    SUPPLY = 1_000_000_000.0

    def block0_bucket(pct):
        if pct is None: return None
        return 'none' if pct <= 0 else ('0-5%' if pct < 5 else ('5-15%' if pct < 15 else '15%+'))


def _iso(t): return time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(t)) if t else None


def block0_from_trades(trades, created_t, creator):
    if created_t is None: return None
    if not trades: return None                                   # nothing traded yet: we cannot say
    first = trades[0]
    if abs(first['t'] - created_t) > 5.0 or first.get('slot') is None: return 0.0
    s0 = first['slot']
    return round(100.0 * sum(x['tokens'] for x in trades if x['side'] == 'buy' and x.get('slot') == s0 and x['wallet'] != creator) / SUPPLY, 2)


def _db_rows(store, mints):
    db = getattr(getattr(store, 'creator_db', None), 'db', None)
    if db is None or not mints: return {}
    q = ','.join('?' * len(mints))
    with store.lock:
        rows = db.execute(f'SELECT mint, creator, created_t, symbol, sol_curve, block0_others_pct, migrated_t FROM tokens WHERE mint IN ({q})',
                          list(mints)).fetchall()
    return {r[0]: r for r in rows}


def token_facts(store, mints):
    """{mint: facts or None (we never recorded this token)} for a list of mints."""
    rows = _db_rows(store, mints); out = {}
    for m in mints:
        with store.lock:
            created = store.created.get(m); migrated = store.migrated.get(m); meta = dict(store.meta.get(m) or {})
            trades = list(store.trades.get(m) or [])
        r = rows.get(m)
        if created is None and r is None: out[m] = None; continue
        creator = meta.get('creator') or (r[1] if r else None)
        if r is not None and r[5] is not None: b0 = round(r[5], 2)
        else: b0 = block0_from_trades(trades, created, creator)
        if trades: sol = all(x.get('sol_curve', True) for x in trades)
        else: sol = None if r is None or r[4] is None else bool(r[4])
        mig = migrated or (r[6] if r else None)
        out[m] = {'symbol': meta.get('symbol') or (r[3] if r else None), 'name': meta.get('name'), 'creator': creator,
                  'created': _iso(created or (r[2] if r else None)), 'sol_curve': sol,
                  'block0_others_pct': b0, 'block0_bucket': block0_bucket(b0),
                  'migrated': mig is not None, 'migrated_at': _iso(mig)}
    return out


def recent_migrations(store, hours=6, limit=50, now=None):
    """Tokens that migrated to PumpSwap in the last `hours`, newest first, with our block-0 facts."""
    now = now or time.time(); cut = now - hours * 3600
    with store.lock: seen = {m: t for m, t in store.migrated.items() if t >= cut}
    db = getattr(getattr(store, 'creator_db', None), 'db', None)
    if db is not None:
        with store.lock:
            for m, t in db.execute('SELECT mint, migrated_t FROM tokens WHERE migrated_t >= ? ORDER BY migrated_t DESC LIMIT ?', (cut, limit * 2)).fetchall():
                seen.setdefault(m, t)
    mints = [m for m, _ in sorted(seen.items(), key=lambda x: -x[1])[:limit]]
    facts = token_facts(store, mints)
    return [dict(facts[m] or {}, mint=m) for m in mints]


class Survival:
    """Day-7 survival per block-0 bucket from the Launch Survival job (survival.json), to put one token in context. Re-read on change."""
    def __init__(self, path):
        self.path, self.mtime, self.data = path, None, None

    def context(self, day='7', group='sol_curve_only'):
        try: m = os.path.getmtime(self.path)
        except (OSError, TypeError): return None
        if m != self.mtime:
            try:
                with open(self.path) as f: self.data = json.load(f)
                self.mtime = m
            except (OSError, json.JSONDecodeError): return None
        d = self.data or {}; thr = d.get('main_threshold_usd', 1000)
        g = (d.get('survival') or {}).get(group) or {}
        rows = {b: {'tokens': (g.get(b) or {}).get(day, {}).get('n'), 'alive_pct': (g.get(b) or {}).get(day, {}).get(f'alive_{thr}_pct')}
                for b in ('none', '0-5%', '5-15%', '15%+')}
        return {'day': int(day), 'threshold_usd': thr, 'by_bucket': rows, 'generated_utc': d.get('generated_utc'),
                'meaning': f'share of migrated SOL-curve pump.fun tokens whose PumpSwap pool still traded ${thr}+ on day {day} after migration, '
                           'by how much of the supply other wallets bought in block 0. Correlation, not cause.',
                'source': 'Launch Survival (Jotaxiom recorder + CoinGecko daily pool volume)'}
