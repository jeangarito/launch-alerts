"""Watchlist per wallet, saved only with a message signed by that wallet (Mobile Wallet Adapter / Seeker Connect signMessages).

No transaction, no money, nothing on-chain: the signature only proves that whoever saves or loads a watchlist controls the wallet.
The message is plain text, so the user can read exactly what they sign in their wallet app:

    Launch Alerts: save my watchlist
    Wallet: <base58 address>
    Tokens: <mint>,<mint>,...
    Issued: 2026-12-08T12:00:00Z

    Launch Alerts: load my watchlist
    Wallet: <base58 address>
    Issued: 2026-12-08T12:00:00Z

Replay protection: 'Issued' must be within 10 minutes of the server clock, and a save must be newer than the last saved one.
"""
import re, sqlite3, threading, time
from datetime import datetime, timezone

B58 = re.compile(r'^[1-9A-HJ-NP-Za-km-z]{32,44}$')
SIG58 = re.compile(r'^[1-9A-HJ-NP-Za-km-z]{64,90}$')
TITLES = {'Launch Alerts: save my watchlist': 'save', 'Launch Alerts: load my watchlist': 'load'}
MAX_TOKENS, MAX_WALLETS, MAX_MESSAGE, WINDOW_S = 25, 20000, 2000, 600


class Rejected(Exception):
    pass


def build_message(action, wallet, issued, tokens=()):
    """Same text the app builds (app/features/watchlist/message.ts). Kept here for tests and documentation."""
    title = {v: k for k, v in TITLES.items()}[action]
    lines = [title, f'Wallet: {wallet}'] + ([f'Tokens: {",".join(tokens)}'] if action == 'save' else []) + [f'Issued: {issued}']
    return '\n'.join(lines)


def parse_message(text, now=None):
    if not isinstance(text, str) or len(text) > MAX_MESSAGE: raise Rejected('message too long')
    lines = text.replace('\r\n', '\n').split('\n')
    action = TITLES.get(lines[0].strip()) if lines else None
    if not action: raise Rejected('not a Launch Alerts message')
    f = {}
    for ln in lines[1:]:
        k, sep, v = ln.partition(': ')
        if not sep or k in f: raise Rejected('malformed message')
        f[k] = v.strip()
    want = {'Wallet', 'Issued'} | ({'Tokens'} if action == 'save' else set())
    if set(f) != want: raise Rejected('malformed message')
    if not B58.match(f['Wallet']): raise Rejected('bad wallet address')
    try: issued = datetime.strptime(f['Issued'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=timezone.utc).timestamp()
    except ValueError: raise Rejected('bad Issued time (use YYYY-MM-DDTHH:MM:SSZ, UTC)')
    now = now if now is not None else time.time()
    if abs(now - issued) > WINDOW_S: raise Rejected('message expired: sign again')
    tokens = []
    if action == 'save':
        tokens = [t for t in f['Tokens'].split(',') if t] if f['Tokens'] else []
        if len(tokens) > MAX_TOKENS: raise Rejected(f'at most {MAX_TOKENS} tokens')
        if any(not B58.match(t) for t in tokens): raise Rejected('bad token address')
        tokens = list(dict.fromkeys(tokens))
    return {'action': action, 'wallet': f['Wallet'], 'issued': issued, 'tokens': tokens}


def verify_signature(wallet, message, signature_b58):
    """ed25519 check of the signature over the exact UTF-8 bytes of the message. Uses solders (installed with x402[svm])."""
    from solders.pubkey import Pubkey
    from solders.signature import Signature
    if not isinstance(signature_b58, str) or not SIG58.match(signature_b58): return False
    try: return Signature.from_string(signature_b58).verify(Pubkey.from_string(wallet), message.encode('utf-8'))
    except Exception: return False


class Watchlists:
    def __init__(self, path=':memory:', verify=verify_signature, clock=time.time):
        self.db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
        self.db.execute('CREATE TABLE IF NOT EXISTS watchlist (wallet TEXT PRIMARY KEY, tokens TEXT, issued REAL, saved REAL)')
        self.lock, self.verify, self.clock = threading.Lock(), verify, clock

    def handle(self, message, signature):
        p = parse_message(message, self.clock())
        if not self.verify(p['wallet'], message, signature): raise Rejected('signature does not match the wallet')
        with self.lock:
            row = self.db.execute('SELECT tokens, issued FROM watchlist WHERE wallet = ?', (p['wallet'],)).fetchone()
            if p['action'] == 'load':
                return {'wallet': p['wallet'], 'tokens': row[0].split(',') if row and row[0] else [], 'saved': bool(row)}
            if row and p['issued'] <= row[1]: raise Rejected('an equal or newer watchlist is already saved')
            if not row and self.db.execute('SELECT COUNT(*) FROM watchlist').fetchone()[0] >= MAX_WALLETS: raise Rejected('storage full, try later')
            self.db.execute('INSERT OR REPLACE INTO watchlist VALUES (?,?,?,?)', (p['wallet'], ','.join(p['tokens']), p['issued'], self.clock()))
            return {'wallet': p['wallet'], 'tokens': p['tokens'], 'saved': True}
