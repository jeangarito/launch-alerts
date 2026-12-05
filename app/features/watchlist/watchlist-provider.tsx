import { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { DEFAULT_THRESHOLD_USD } from '@/lib/alerts'
import { MAX_FOLLOWED, storage, Watchlist } from '@/lib/storage'

interface WatchlistContextValue {
  ready: boolean
  watchlist: Watchlist
  isFollowed: (mint: string) => boolean
  follow: (mint: string) => Promise<void>
  unfollow: (mint: string) => Promise<void>
  setThreshold: (mint: string, usd: number) => Promise<void>
  thresholdOf: (mint: string) => number
  replace: (mints: string[]) => Promise<void>
}

const Ctx = createContext<WatchlistContextValue>({} as WatchlistContextValue)

export function useWatchlist() {
  return useContext(Ctx)
}

export function WatchlistProvider({ children }: PropsWithChildren) {
  const [watchlist, setWatchlist] = useState<Watchlist>({ mints: [], thresholds: {} })
  const [ready, setReady] = useState(false)

  useEffect(() => {
    storage.getWatchlist().then((w) => {
      setWatchlist(w)
      setReady(true)
    })
  }, [])

  const save = useCallback(async (next: Watchlist) => {
    setWatchlist(next)
    await storage.setWatchlist(next)
  }, [])

  const value = useMemo<WatchlistContextValue>(
    () => ({
      ready,
      watchlist,
      isFollowed: (m) => watchlist.mints.includes(m),
      async follow(m) {
        if (watchlist.mints.includes(m)) return
        if (watchlist.mints.length >= MAX_FOLLOWED) throw new Error(`You can follow up to ${MAX_FOLLOWED} tokens`)
        await save({ ...watchlist, mints: [m, ...watchlist.mints] })
      },
      async unfollow(m) {
        const thresholds = { ...watchlist.thresholds }
        delete thresholds[m]
        await save({ mints: watchlist.mints.filter((x) => x !== m), thresholds })
      },
      async setThreshold(m, usd) {
        await save({ ...watchlist, thresholds: { ...watchlist.thresholds, [m]: usd } })
      },
      thresholdOf: (m) => watchlist.thresholds[m] ?? DEFAULT_THRESHOLD_USD,
      async replace(mints) {
        const keep = Object.fromEntries(Object.entries(watchlist.thresholds).filter(([k]) => mints.includes(k)))
        await save({ mints: mints.slice(0, MAX_FOLLOWED), thresholds: keep })
      },
    }),
    [ready, save, watchlist],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
