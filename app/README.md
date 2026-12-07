# Launch Alerts app

Expo / React Native app, scaffolded from the official Solana Mobile template `expo-kit-minimal`. See the [main README](../README.md).

```bash
npm install
npm test          # unit + screen tests (no device, no wallet, no network)
npm run android   # build and run on a device or emulator
```

| Folder                                  | What                                                                          |
| --------------------------------------- | ----------------------------------------------------------------------------- |
| `app/`                                  | screens (expo-router): Just migrated, Watching, Wallet & alerts, token detail |
| `components/seeker-wallet-provider.tsx` | Seeker Connect / Mobile Wallet Adapter (from the template)                    |
| `features/watchlist/`                   | local watchlist, signed save/load message                                     |
| `lib/alerts.ts`                         | alert rules (migration, volume crossing, cooldown), pure and tested           |
| `lib/background.ts`                     | background task + local notifications                                         |
| `lib/api.ts`                            | client for the backend `/v1/alerts` routes                                    |
