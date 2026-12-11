# Respuestas para el formulario de Superteam Earn (track Seeker mobile apps)

Copia y pega cada bloque. Están en inglés porque el formulario y los jueces van en inglés. Rellena los huecos `<…>` el viernes.

**Project name**
Launch Alerts

**One-line pitch**
pump.fun launch alerts on your Solana phone: get notified when a token you follow migrates or its volume spikes, with block-0 sniping facts and CoinGecko onchain market data in plain words.

**GitHub repo**
<https://github.com/jeangarito/launch-alerts>

**APK link**
<https://github.com/jeangarito/launch-alerts/releases/tag/v0.2.1>

**Demo video**
<YouTube / Loom link>

**Role of the CoinGecko API**
CoinGecko onchain data is the market half of every screen and every alert. Our backend (the key never ships in the APK) calls `/onchain/networks/solana/tokens/multi/{addresses}?include=top_pools` to get each followed token's price, FDV, liquidity and its top pools (PumpSwap pool and bonding curve) with 5m/1h/6h/24h volume, price change, trades, buyers and sellers. One call covers a whole watchlist of up to 30 tokens. `/pools/{pool}/ohlcv/{minute|hour|day}` draws the volume chart. Alerts fire when the 1-hour USD volume of the token's PumpSwap pool crosses the user's level, and a PumpSwap pool in the top pools confirms a migration. The "1.9% vs 6.8% still trading on day 7" context (recomputed daily) comes from our Launch Survival study, built on CoinGecko daily pool OHLCV. Responses are cached server-side and run on their own call budget. CoinGecko is attributed under every block that shows its data.

**How it uses Solana Mobile (Mobile Wallet Adapter)**
Native Android app (Expo + React Native) scaffolded from the official Solana Mobile `expo-kit-minimal` template. It uses Solana Mobile Wallet Adapter (`@solana-mobile/mobile-wallet-adapter-protocol` through `@wallet-ui/react-native-kit`), so it works with the Seeker wallet, Phantom or Solflare on any Android phone: `authorize` on mainnet, an authorization kept between launches, and `signMessages` to sign a readable text message that saves or loads the user's watchlist under their wallet. The server verifies the ed25519 signature and rejects expired or replayed messages. No transaction and no funds are ever involved. Background checks (expo-background-task / WorkManager) and local notifications make it a phone-first product: the alert reaches you where your wallet already lives.

**Team members**
<@Jinox51 (X) — Jean, solo builder; built with AI assistants>

**Anything else / notes for judges**
Install: download the APK from the release, allow installing from that source, open it. Any MWA wallet (Phantom, Solflare, Seeker wallet) with an empty account works, because the app only asks to sign a message. Block-0 data comes from our own recorder of the pump.fun program on Solana mainnet. This is a separate project from our Analytics-track entry (Launch Survival), and it reuses the same recorder as a data source.
