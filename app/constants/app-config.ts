import type { AppIdentity } from '@wallet-ui/react-native-kit'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'

export class AppConfig {
  /**
   * Server that proxies CoinGecko (the CoinGecko key lives there, never in this app). Override with EXPO_PUBLIC_API_URL.
   * Same server under two names: some phones' DNS does not resolve sslip.io, so the app tries the next one on a network error.
   */
  static apiUrls: string[] = [
    ...new Set(
      [process.env.EXPO_PUBLIC_API_URL ?? '', 'https://launchalerts.duckdns.org', 'https://5.222.6.238.sslip.io']
        .map((u) => u.trim().replace(/\/+$/, ''))
        .filter(Boolean),
    ),
  ]
  static apiUrl: string = AppConfig.apiUrls[0]
  /** Shown by the wallet when it asks the user to approve. Mobile Wallet Adapter needs an absolute https URI. */
  static identity: AppIdentity = { name: 'Launch Alerts', uri: 'https://launchalerts.duckdns.org' }
  /**
   * The wallet is only used to sign a plain-text message (save / load the watchlist). No transaction is ever sent and no funds
   * are needed. Mainnet because every wallet app supports it over Mobile Wallet Adapter (some refuse devnet), and the token
   * data is mainnet too (pump.fun + CoinGecko onchain). Signing a message costs nothing and moves nothing.
   */
  static networks: SolanaCluster[] = [createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' })]
}
