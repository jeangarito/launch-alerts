import type { Address } from '@solana/kit'
import { MobileWalletProvider, SolanaCluster, useMobileWallet, type AppIdentity } from '@wallet-ui/react-native-kit'
import { createContext, PropsWithChildren, useContext, useMemo } from 'react'

/**
 * Wallet connection with the Solana Mobile Wallet Adapter (MWA): works with any MWA wallet on Android (Seeker's Seed
 * Vault wallet, Phantom, Solflare, ...). The app only connects and signs text messages: it never sends a transaction.
 */
export interface WalletAccount {
  address: Address
  label: string
}

export interface WalletContextValue {
  account?: WalletAccount
  connect: () => Promise<WalletAccount>
  disconnect: () => Promise<void>
  /** Returns the wallet's signed payload (the message followed by the 64-byte ed25519 signature). */
  signMessages: (message: Uint8Array) => Promise<Uint8Array>
}

const WalletContext = createContext<WalletContextValue>({} as WalletContextValue)

export function useWallet() {
  return useContext(WalletContext)
}

function WalletBridge({ children }: PropsWithChildren) {
  const mwa = useMobileWallet()
  const account = mwa.account
    ? { address: mwa.account.address as Address, label: String(mwa.account.label) }
    : undefined
  const value = useMemo<WalletContextValue>(
    () => ({
      account,
      async connect() {
        const a = await mwa.connect()
        return { address: a.address as Address, label: String(a.label ?? a.address) }
      },
      async disconnect() {
        await mwa.disconnect()
      },
      async signMessages(message) {
        if (!account) throw new Error('Connect a wallet first')
        return await mwa.signMessages(message)
      },
    }),
    [account?.address, mwa], // eslint-disable-line react-hooks/exhaustive-deps
  )
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}

export function WalletProvider({
  children,
  cluster,
  identity,
}: PropsWithChildren<{ cluster: SolanaCluster; identity: AppIdentity }>) {
  return (
    <MobileWalletProvider cluster={cluster} identity={identity}>
      <WalletBridge>{children}</WalletBridge>
    </MobileWalletProvider>
  )
}
