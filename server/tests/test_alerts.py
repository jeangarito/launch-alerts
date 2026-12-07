"""Launch Alerts routes: no network, no keys. CoinGecko is a fake opener; wallets are throwaway keypairs made in the test."""
import io, json, os, sqlite3, sys, tempfile, threading, time, unittest, urllib.error
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from launch_alerts.coingecko import CoinGecko, Unavailable, parse_ohlcv, parse_tokens
from launch_alerts.facts import block0_from_trades, recent_migrations, token_facts
from launch_alerts.watchlist import Rejected, Watchlists, build_message, parse_message, verify_signature

MINT = 'So11111111111111111111111111111111111111112'
MINT2 = '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr'
POOL = 'Hg5ZLqQrjgL3nqGrXaEjBu3tRmKoy8gQLtyLcQQyxkFZ'
CREATOR = 'CxZ3DU7yj4twWn6mgf6Txx2ZiZDMJMUZ7UdwraHi4F4'
SNIPER = '9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM'

CG_MULTI = {'data': [{'id': f'solana_{MINT}', 'type': 'token',
                      'attributes': {'address': MINT, 'name': 'Test', 'symbol': 'TST', 'image_url': 'missing.png', 'price_usd': '0.0001',
                                     'fdv_usd': '100000', 'market_cap_usd': None, 'total_reserve_in_usd': '25000', 'volume_usd': {'h24': '50000'}},
                      'relationships': {'top_pools': {'data': [{'id': f'solana_{POOL}', 'type': 'pool'}, {'id': 'solana_CURVE', 'type': 'pool'}]}}}],
            'included': [{'id': f'solana_{POOL}', 'type': 'pool',
                          'attributes': {'address': POOL, 'name': 'TST / SOL', 'pool_created_at': '2026-12-01T00:00:00Z', 'base_token_price_usd': '0.0001',
                                         'reserve_in_usd': '25000', 'volume_usd': {'m5': '10', 'h1': '1200', 'h6': '9000', 'h24': '45000'},
                                         'price_change_percentage': {'m5': '0.1', 'h1': '-3', 'h6': '10', 'h24': '50'},
                                         'transactions': {'h1': {'buys': 10, 'sells': 5}, 'h24': {'buys': 300, 'sells': 200, 'buyers': 120, 'sellers': 90}}},
                          'relationships': {'dex': {'data': {'id': 'pumpswap', 'type': 'dex'}}}},
                         {'id': 'solana_CURVE', 'type': 'pool',
                          'attributes': {'address': 'CURVE', 'reserve_in_usd': '9000', 'volume_usd': {'h24': '5000'}},
                          'relationships': {'dex': {'data': {'id': 'pump-fun', 'type': 'dex'}}}}]}
CG_OHLCV = {'data': {'attributes': {'ohlcv_list': [[1765000000, 1, 2, 0.5, 1.5, 300.0], [1764996400, 1, 1, 1, 1, 100.0]]}}}


class FakeOpener:
    def __init__(self, routes): self.routes, self.calls = routes, []

    def __call__(self, req, timeout=None):
        self.calls.append(req.full_url)
        assert req.headers.get('X-cg-pro-api-key') == 'test-key'   # the key goes in the header, never in the URL
        for frag, resp in self.routes.items():
            if frag in req.full_url:
                if isinstance(resp, int): raise urllib.error.HTTPError(req.full_url, resp, 'x', {}, None)
                return io.BytesIO(json.dumps(resp).encode())
        raise urllib.error.HTTPError(req.full_url, 404, 'nf', {}, None)


class FakeCreatorDB:
    def __init__(self):
        self.db = sqlite3.connect(':memory:', check_same_thread=False, isolation_level=None)
        self.db.execute('''CREATE TABLE tokens (mint TEXT PRIMARY KEY, creator TEXT, created_t REAL, symbol TEXT, sol_curve INTEGER,
                           traded INTEGER, block0_others_pct REAL, peak_mc_sol_20m REAL, creator_sold_frac_20m REAL, migrated_t REAL)''')


class FakeStore:
    """Same attributes the real launch_risk.live.LiveStore has and that Launch Alerts reads."""
    def __init__(self):
        self.lock = threading.Lock(); self.created, self.migrated, self.meta, self.trades = {}, {}, {}, {}; self.creator_db = FakeCreatorDB()


def tr(t, slot, wallet, side, tokens): return {'t': t, 'slot': slot, 'wallet': wallet, 'side': side, 'tokens': tokens, 'sol': 1.0, 'price': 1e-8, 'sol_curve': True}


class TestCoinGecko(unittest.TestCase):
    def test_parse_tokens_picks_pumpswap_and_main_pool(self):
        t = parse_tokens(CG_MULTI)[MINT]
        self.assertEqual(t['pumpswap_pool']['address'], POOL)
        self.assertEqual(t['main_pool']['address'], POOL)
        self.assertEqual(t['pumpswap_pool']['volume_usd']['h1'], 1200.0)
        self.assertEqual(t['pumpswap_pool']['trades_h24'], 500)
        self.assertIsNone(t['image_url'])

    def test_parse_ohlcv_sorted_oldest_first(self):
        rows = parse_ohlcv(CG_OHLCV)
        self.assertEqual([r[0] for r in rows], [1764996400, 1765000000]); self.assertEqual(rows[1][5], 300.0)
        self.assertIsNone(parse_ohlcv(None))

    def test_cache_means_one_call_for_many_requests(self):
        op = FakeOpener({'/tokens/multi/': CG_MULTI}); cg = CoinGecko('test-key', 'pro', opener=op)
        for _ in range(5): out = cg.tokens([MINT, MINT2])
        self.assertEqual(len(op.calls), 1)
        self.assertIsNotNone(out[MINT]); self.assertIsNone(out[MINT2])   # MINT2 not listed: cached as missing

    def test_budget_stops_calls(self):
        op = FakeOpener({'/ohlcv/': CG_OHLCV}); cg = CoinGecko('test-key', 'pro', per_minute=2, per_day=100, opener=op)
        cg.ohlcv(POOL, 'hour'); cg.ohlcv(POOL, 'day')
        with self.assertRaises(Unavailable): cg.ohlcv(POOL, 'minute')
        self.assertEqual(len(op.calls), 2)
        self.assertEqual(cg.usage()['calls_today'], 2)

    def test_no_key_no_call(self):
        op = FakeOpener({}); cg = CoinGecko('', 'pro', opener=op)
        with self.assertRaises(Unavailable): cg.tokens([MINT])
        self.assertEqual(op.calls, [])

    def test_429_is_not_retried(self):
        op = FakeOpener({'/ohlcv/': 429}); cg = CoinGecko('test-key', 'pro', opener=op)
        with self.assertRaises(Unavailable): cg.ohlcv(POOL)
        self.assertEqual(len(op.calls), 1)

    def test_unknown_plan_falls_back_to_pro(self):
        cg = CoinGecko('test-key', 'Pro ', opener=FakeOpener({})); self.assertIn('pro-api', cg.base)
        cg = CoinGecko('test-key', 'nonsense', opener=FakeOpener({})); self.assertIn('pro-api', cg.base)

    def test_usage_never_shows_the_key(self):
        cg = CoinGecko('test-key', 'pro', opener=FakeOpener({}))
        self.assertNotIn('test-key', json.dumps(cg.usage()))


class TestFacts(unittest.TestCase):
    def setUp(self):
        self.st = FakeStore(); now = time.time(); self.now = now
        self.st.created[MINT] = now - 600; self.st.meta[MINT] = {'name': 'Test', 'symbol': 'TST', 'creator': CREATOR}
        self.st.trades[MINT] = [tr(now - 599, 100, CREATOR, 'buy', 30e6), tr(now - 599, 100, SNIPER, 'buy', 200e6), tr(now - 500, 120, SNIPER, 'sell', 1e6)]
        self.st.migrated[MINT] = now - 60

    def test_block0_live(self):
        f = token_facts(self.st, [MINT])[MINT]
        self.assertEqual(f['block0_others_pct'], 20.0); self.assertEqual(f['block0_bucket'], '15%+'); self.assertTrue(f['migrated'])

    def test_block0_rules(self):
        self.assertIsNone(block0_from_trades([tr(0, 1, SNIPER, 'buy', 1)], None, CREATOR))       # creation not seen: unknown
        self.assertEqual(block0_from_trades([tr(10, 1, SNIPER, 'buy', 1)], 0, CREATOR), 0.0)      # first trade 10 s later: none

    def test_db_row_used_after_memory_prune(self):
        self.st.creator_db.db.execute('INSERT INTO tokens VALUES (?,?,?,?,?,?,?,?,?,?)', (MINT2, CREATOR, self.now - 86400, 'OLD', 1, 1, 3.5, 50, 0.1, self.now - 3600))
        f = token_facts(self.st, [MINT2, POOL])
        self.assertEqual(f[MINT2]['block0_bucket'], '0-5%'); self.assertEqual(f[MINT2]['symbol'], 'OLD'); self.assertIsNone(f[POOL])

    def test_recent_migrations_newest_first(self):
        self.st.creator_db.db.execute('INSERT INTO tokens VALUES (?,?,?,?,?,?,?,?,?,?)', (MINT2, CREATOR, self.now - 86400, 'OLD', 1, 1, 0, 50, 0.1, self.now - 3600))
        rows = recent_migrations(self.st, hours=6)
        self.assertEqual([r['mint'] for r in rows], [MINT, MINT2])


class TestWatchlist(unittest.TestCase):
    def setUp(self):
        from solders.keypair import Keypair
        self.kp = Keypair(); self.wallet = str(self.kp.pubkey()); self.now = 1_765_000_000.0
        self.issued = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(self.now)); self.wl = Watchlists(clock=lambda: self.now)

    def sign(self, msg): return str(self.kp.sign_message(msg.encode()))

    def test_save_then_load(self):
        msg = build_message('save', self.wallet, self.issued, [MINT, MINT2])
        self.assertEqual(self.wl.handle(msg, self.sign(msg))['tokens'], [MINT, MINT2])
        self.now += 5; issued2 = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(self.now))
        load = build_message('load', self.wallet, issued2)
        self.assertEqual(self.wl.handle(load, self.sign(load)), {'wallet': self.wallet, 'tokens': [MINT, MINT2], 'saved': True})

    def test_wrong_signer_rejected(self):
        from solders.keypair import Keypair
        msg = build_message('save', self.wallet, self.issued, [MINT])
        with self.assertRaises(Rejected): self.wl.handle(msg, str(Keypair().sign_message(msg.encode())))

    def test_tampered_message_rejected(self):
        msg = build_message('save', self.wallet, self.issued, [MINT]); sig = self.sign(msg)
        with self.assertRaises(Rejected): self.wl.handle(msg.replace(MINT, MINT2), sig)

    def test_replay_rejected(self):
        msg = build_message('save', self.wallet, self.issued, [MINT]); sig = self.sign(msg)
        self.wl.handle(msg, sig)
        with self.assertRaises(Rejected): self.wl.handle(msg, sig)

    def test_expired_rejected(self):
        old = time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime(self.now - 3600))
        msg = build_message('save', self.wallet, old, [MINT])
        with self.assertRaises(Rejected): self.wl.handle(msg, self.sign(msg))

    def test_parse_limits(self):
        with self.assertRaises(Rejected): parse_message('hello', self.now)
        with self.assertRaises(Rejected): parse_message(build_message('save', self.wallet, self.issued, ['bad!']), self.now)
        with self.assertRaises(Rejected): parse_message(build_message('save', self.wallet, self.issued, [MINT]) + '\nExtra: x', self.now)
        self.assertEqual(parse_message(build_message('save', self.wallet, self.issued, []), self.now)['tokens'], [])
        self.assertFalse(verify_signature(self.wallet, 'x', 'not-a-signature'))


try:
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    HAVE_FASTAPI = True
except ImportError:
    HAVE_FASTAPI = False


@unittest.skipUnless(HAVE_FASTAPI, 'fastapi not installed')
class TestRoutes(unittest.TestCase):
    def setUp(self):
        from launch_alerts.router import make_router
        self.tmp = tempfile.TemporaryDirectory(); st = FakeStore(); now = time.time()
        st.created[MINT] = now - 600; st.meta[MINT] = {'symbol': 'TST', 'creator': CREATOR}
        st.trades[MINT] = [tr(now - 599, 100, SNIPER, 'buy', 200e6)]; st.migrated[MINT] = now - 60
        surv = os.path.join(self.tmp.name, 'survival.json')
        with open(surv, 'w') as f:
            json.dump({'main_threshold_usd': 1000, 'generated_utc': 'x', 'survival': {'sol_curve_only': {'15%+': {'7': {'n': 100, 'alive_1000_pct': 1.8}},
                                                                                                         'none': {'7': {'n': 300, 'alive_1000_pct': 7.8}}}}}, f)
        self.op = FakeOpener({'/tokens/multi/': CG_MULTI, '/ohlcv/': CG_OHLCV})
        app = FastAPI(); app.include_router(make_router(st, CoinGecko('test-key', 'pro', opener=self.op), Watchlists(), surv))
        self.c = TestClient(app)

    def tearDown(self): self.tmp.cleanup()

    def test_tokens(self):
        r = self.c.get('/v1/alerts/tokens', params={'mints': f'{MINT},{MINT2}'}); self.assertEqual(r.status_code, 200)
        j = r.json(); a, b = j['tokens']
        self.assertEqual(a['ours']['block0_bucket'], '15%+'); self.assertEqual(a['market']['pumpswap_pool']['address'], POOL)
        self.assertEqual(b['market_status'], 'not_listed'); self.assertIsNone(b['ours'])
        self.assertIn('CoinGecko', j['attribution']); self.assertEqual(j['context']['by_bucket']['15%+']['alive_pct'], 1.8)

    def test_tokens_validation(self):
        self.assertEqual(self.c.get('/v1/alerts/tokens', params={'mints': 'bad'}).status_code, 400)
        too_many = ','.join(MINT[:-1] + c for c in 'ABCDEFGHJKLMNPQRSTUVWXYZabcdef')   # 30 valid-looking mints
        self.assertIn(self.c.get('/v1/alerts/tokens', params={'mints': too_many}).status_code, (400, 422))

    def test_ohlcv(self):
        r = self.c.get(f'/v1/alerts/ohlcv/{POOL}', params={'tf': 'hour'}); self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()['candles']), 2)
        self.assertEqual(self.c.get(f'/v1/alerts/ohlcv/{POOL}', params={'tf': 'week'}).status_code, 400)

    def test_migrations_cached_one_query(self):
        import launch_alerts.router as R
        calls = []; real = R.recent_migrations
        R.recent_migrations = lambda *a, **k: calls.append(a[1:]) or real(*a, **k)
        try:
            for h in (2, 3, 2.5, 3):
                j = self.c.get('/v1/alerts/migrations', params={'hours': h, 'limit': 1}).json(); self.assertEqual(j['hours'], 3); self.assertLessEqual(len(j['tokens']), 1)
            self.c.get('/v1/alerts/migrations', params={'hours': 100})
        finally:
            R.recent_migrations = real
        self.assertEqual(calls, [(3, 100), (48, 100)])

    def test_migrations_and_health(self):
        j = self.c.get('/v1/alerts/migrations').json(); self.assertEqual(j['tokens'][0]['mint'], MINT)
        h = self.c.get('/v1/alerts/health').json(); self.assertTrue(h['coingecko']['key_configured']); self.assertNotIn('test-key', json.dumps(h))

    def test_watchlist_bad_signature(self):
        msg = build_message('load', MINT2, time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()))
        r = self.c.post('/v1/alerts/watchlist', json={'message': msg, 'signature': '1' * 88}); self.assertEqual(r.status_code, 400)


if __name__ == '__main__':
    unittest.main()
