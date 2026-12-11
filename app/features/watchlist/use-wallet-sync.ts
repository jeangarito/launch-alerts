import { useWallet } from '@/components/wallet-provider'
import { useWatchlist } from '@/features/watchlist/watchlist-provider'
import { buildWatchlistMessage, signatureFromSignedPayload, toBase58 } from '@/features/watchlist/message'
import { AppState } from 'react-native'
import { api } from '@/lib/api'

/** After the wallet returns, wait (up to 5 s) until the app is in the foreground again before using the network. */
function untilActive(maxMs = 5000): Promise<void> {
  if (AppState.currentState === 'active') return Promise.resolve()
  return new Promise((resolve) => {
    const timer = setTimeout(done, maxMs)
    const sub = AppState.addEventListener('change', (s) => s === 'active' && done())
    function done() {
      clearTimeout(timer)
      sub.remove()
      resolve()
    }
  })
}

/**
 * Save / load the watchlist with the connected wallet: the wallet signs a readable text message (Mobile Wallet Adapter
 * signMessages), the server checks the ed25519 signature and stores the list under that wallet. No transaction, no fees.
 */
export function useWalletSync() {
  const { account, signMessages } = useWallet()
  const { watchlist, replace } = useWatchlist()

  async function signed(action: 'save' | 'load') {
    if (!account) throw new Error('Connect a wallet first')
    const message = buildWatchlistMessage(action, account.address, watchlist.mints)
    const bytes = new TextEncoder().encode(message)
    const payload = await signMessages(bytes)
    await untilActive()
    return { message, signature: toBase58(signatureFromSignedPayload(payload, bytes)) }
  }

  return {
    async save() {
      const { message, signature } = await signed('save')
      const res = await api.watchlist(message, signature)
      return `Saved ${res.tokens.length} token${res.tokens.length === 1 ? '' : 's'} to ${account!.address.slice(0, 4)}…`
    },
    async load() {
      const { message, signature } = await signed('load')
      const res = await api.watchlist(message, signature)
      if (!res.saved) return 'No watchlist saved for this wallet yet'
      await replace(res.tokens)
      return `Loaded ${res.tokens.length} token${res.tokens.length === 1 ? '' : 's'} from your wallet`
    },
  }
}
