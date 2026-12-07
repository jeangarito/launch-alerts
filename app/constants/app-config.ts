import { DappIdentity } from '@solana-mobile/seeker-connect-react-native'
import { createSolanaMainnet, SolanaCluster } from '@wallet-ui/react-native-kit'

export class AppConfig {
  /** Server that proxies CoinGecko (the CoinGecko key lives there, never in this app). Override with EXPO_PUBLIC_API_URL. */
  static apiUrl: string = (process.env.EXPO_PUBLIC_API_URL || 'https://5.222.6.238.sslip.io').replace(/\/$/, '')
  /** Shown by the wallet when it asks the user to approve. Mobile Wallet Adapter needs an absolute https URI. */
  static identity: DappIdentity = { name: 'Launch Alerts', uri: 'https://5.222.6.238.sslip.io' }
  /**
   * The wallet is only used to sign a plain-text message (save / load the watchlist). No transaction is ever sent and no funds
   * are needed. Mainnet because every wallet app supports it over Mobile Wallet Adapter (some refuse devnet), and the token
   * data is mainnet too (pump.fun + CoinGecko onchain). Signing a message costs nothing and moves nothing.
   */
  static networks: SolanaCluster[] = [createSolanaMainnet({ url: 'https://api.mainnet-beta.solana.com' })]
}
