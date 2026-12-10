import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { PropsWithChildren } from 'react'
import { WalletProvider } from '@/components/wallet-provider'
import { AppConfig } from '@/constants/app-config'
import { WatchlistProvider } from '@/features/watchlist/watchlist-provider'

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, staleTime: 30_000 } } })

export function AppProviders({ children }: PropsWithChildren) {
  return (
    <QueryClientProvider client={queryClient}>
      <WalletProvider cluster={AppConfig.networks[0]} identity={AppConfig.identity}>
        <WatchlistProvider>{children}</WatchlistProvider>
      </WalletProvider>
    </QueryClientProvider>
  )
}
