# Launch Alerts

**pump.fun launch alerts on your Solana phone, with CoinGecko onchain data in plain words.**

Follow a pump.fun token and your phone tells you when it **migrates to PumpSwap** or when its **1-hour trading volume crosses your alert**, together with how heavily it was **sniped in block 0** (from our own on-chain recorder) and what that has meant for similar tokens. Pools, volume, liquidity, price and charts come from the **CoinGecko onchain API**.

Built for the CoinGecko × Superteam **"Long Tail"** hackathon, track **Seeker mobile apps with CoinGecko data**. Native Android app (Expo + React Native) scaffolded from the official Solana Mobile template `expo-kit-minimal`.

> Paper only: the app never sends a transaction and never touches funds. The wallet signs a readable text message to save your watchlist, nothing else. Facts, not financial advice.

- **APK:** [Release v0.2.2](https://github.com/jeangarito/launch-alerts/releases/tag/v0.2.2) (`launch-alerts-v0.2.2.apk`)
- **Demo video (≤ 3 min):** [watch on X](https://x.com/Jinox51/status/2131234527288709402) (2 min, recorded on a Samsung Galaxy S23)
- **Backend:** `https://launchalerts.duckdns.org/v1/alerts/health` (same server also as `5.222.6.238.sslip.io`; the app falls back to it)

| Just migrated | Token | Watching | Wallet & alerts |
|---|---|---|---|
| ![Just migrated list with block-0 badges](docs/screenshots/migrated-list.jpg) | ![Token screen: launch facts and CoinGecko pool data](docs/screenshots/token-screen.jpg) | ![Watching: followed token with alert level](docs/screenshots/watching.jpg) | ![Wallet connected with MWA, watchlist signed and saved](docs/screenshots/wallet-signed.jpg) |

## What it does
1. **Just migrated:** pump.fun tokens that left the bonding curve for PumpSwap in the last hours, each with its block-0 badge (none / 0-5% / 5-15% / 15%+ of the supply bought by other wallets in the creation block).
2. **Token screen:** one plain sentence about the launch ("Other wallets bought 22.5% of the supply in the very first block… of migrated tokens like this, 1.9% still traded $1,000+ a day 7 days after migrating, vs 6.8% with no block-0 sniping"), then the CoinGecko pool: liquidity, 1 h / 24 h volume, price change, trades, buyers vs sellers, and a volume chart (6 h / 2 days / 30 days).
3. **Follow & alert:** pick an alert level ($1k, $10k, $50k, $250k of 1-hour volume). About every 15 minutes the phone checks in the background and shows a local notification when a followed token migrates or crosses your level. Tapping it opens the token.
4. **Wallet:** connect with **Mobile Wallet Adapter** (Seeker wallet, Phantom, Solflare or any MWA wallet) and **sign a message** to save the watchlist under your wallet, then load it on another phone with another signature. No transaction, no fees, no funds needed (works with an empty Phantom or Solflare wallet).

Why only on a phone: alerts are only useful if they reach you when it happens, and the phone is where your Solana wallet already lives. The background check, the notification and the wallet signature all run on the device.

## How CoinGecko API is used
The app **never holds a CoinGecko key**. It calls our backend (`server/`, free routes under `/v1/alerts`), which calls CoinGecko with the key kept on the server (environment variable, never logged or returned).

| CoinGecko endpoint (onchain, network `solana`) | Used for | Backend route |
|---|---|---|
| `GET /onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` | price, FDV, liquidity, 24 h volume, and the token's top pools (PumpSwap pool, bonding curve) with 5 m / 1 h / 6 h / 24 h volume, price change, trades, buyers and sellers. Up to 30 tokens per call: one call can serve a whole watchlist | `GET /v1/alerts/tokens?mints=…` |
| `GET /onchain/networks/solana/pools/{pool}/ohlcv/{minute\|hour\|day}` | the volume chart on the token screen | `GET /v1/alerts/ohlcv/{pool}?tf=…` |

- **Migration detection** combines our recorder (the pump.fun Complete event) with CoinGecko: a token whose top pools include a `pumpswap` pool has migrated, even if it is older than our recorder's memory.
- **Volume alerts** use the 1-hour USD volume of the token's PumpSwap pool (or its main pool before migration).
- **Survival context** (e.g. "1.9% vs 6.8% still trading on day 7"; live numbers, recomputed daily) comes from our Launch Survival study, which measures daily pool volume with CoinGecko OHLCV.
- **Economical:** server-side cache (120 s per token, 300 s per chart), its own budget (30 calls/min, 2,000/day by default) so it never starves our other jobs, no retry loops on 429.
- **Attribution:** "Market data provided by CoinGecko" under every block that shows CoinGecko data, plus an `attribution` field in every API response that carries it.

## How Solana Mobile is used
- **Template:** scaffolded from the official Solana Mobile `expo-kit-minimal` template (Expo SDK 58, React Native 0.88, `@solana/kit`).
- **Wallet:** Solana Mobile Wallet Adapter through `@wallet-ui/react-native-kit` (`@solana-mobile/mobile-wallet-adapter-protocol`): `authorize` on mainnet, authorization kept between launches, and **`signMessages`** to sign the watchlist message. It works with any MWA wallet: the Seeker's own wallet, Phantom or Solflare on any Android phone, so judges can test it without a Seeker.
- **Signed watchlist:** the wallet signs a plain-text message (`Launch Alerts: save my watchlist / Wallet / Tokens / Issued`). The server checks the ed25519 signature against the wallet address, rejects messages older than 10 minutes and replays. Format in [`server/launch_alerts/watchlist.py`](server/launch_alerts/watchlist.py) and [`app/features/watchlist/message.ts`](app/features/watchlist/message.ts).
- **Phone-native features:** background task (`expo-background-task`, Android WorkManager) + local notifications (`expo-notifications`) with no push service or Firebase; deep link from a notification to the token screen (`launchalerts://`).
- **Tested on a real phone:** Samsung Galaxy S23 with Solflare: connect, then sign & save / sign & load the watchlist (screenshot above).
- **If the wallet opens and comes straight back** ("association cancelled"): turn off the phone's **battery saver / power saving mode**. On Samsung it blocks the local connection between the app and the wallet. If the wallet asks you to unlock it, unlock and tap Connect again.
- **Network:** Solana mainnet. The wallet only signs a text message (no transaction, no fees, an empty wallet works); token data is mainnet too (pump.fun program + CoinGecko onchain).

## Data from Solana (our recorder)
A service of the Jotaxiom project listens to the **pump.fun program on Solana mainnet** (`logsSubscribe`) and decodes every Create, Trade and Complete (migration) event. From it the backend gives, per token: creator, creation time, **block-0 buying** (share of supply bought by other wallets in the slot of the first trade, when it came within 5 s of the creation; unknown if the recorder missed the creation, never a fake 0), curve type, and migration time.

## Run it yourself

### App
Requirements: Node 22, an Android device or emulator with a Mobile Wallet Adapter wallet (Phantom, Solflare, Seeker wallet or the MWA Fake Wallet), and the Android SDK for local builds.
```bash
cd app
cp .env.example .env            # optional: point the app to your own backend
npm install
npm test                        # 23 tests, no network, no wallet
npm run android                 # build, install and start on a device/emulator
```
No Android SDK? Push to `main` and GitHub Actions builds the APK and publishes it to the Release `v<version>` (version from `app/app.json`) (see `.github/workflows/android.yml`).

### Backend
The routes mount on the Jotaxiom launch API (FastAPI) with one line; see [`server/INSTALL.md`](server/INSTALL.md).
```bash
cd server
pip install fastapi httpx solders
python -m unittest discover -s tests      # 24 tests, no network, no keys
```
Set `COINGECKO_API_KEY` (and `COINGECKO_PLAN=demo` for a free Demo key) **in the server environment only**. Never commit a key.

## Honest notes
- Block-0 sniping goes with tokens that die sooner after migrating; that is a correlation measured on our data, not a cause, and not a trading signal.
- Android decides when background checks run (roughly every 15 minutes, later on low battery or Doze). Alerts can arrive late; "Check now" runs one at once.
- Very new tokens can take a few minutes to appear on CoinGecko; the app says so instead of showing zeros.
- The APK is signed with the React Native debug key for side-loading. A dApp Store release will use a dedicated key.

## Structure
```
app/      Expo / React Native app (Solana Mobile expo-kit-minimal template)
server/   launch_alerts: free /v1/alerts routes for the Jotaxiom API (CoinGecko proxy, block-0 facts, signed watchlists)
.github/  Android APK build (GitHub Actions)
```

Author: [@Jinox51](https://x.com/Jinox51) · Market data provided by [CoinGecko](https://www.coingecko.com/en/api)
