import AsyncStorage from '@react-native-async-storage/async-storage'
import type { Snapshot } from '@/lib/alerts'

/** What the phone keeps locally. Nothing secret: token addresses, alert thresholds and the last check of each token. */
export interface Watchlist {
  mints: string[]
  thresholds: Record<string, number>
}

const WATCHLIST = 'launch-alerts/watchlist/v1'
const SNAPSHOTS = 'launch-alerts/snapshots/v1'
const LAST_RUN = 'launch-alerts/last-run/v1'
export const MAX_FOLLOWED = 25

async function read<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export const storage = {
  getWatchlist: () => read<Watchlist>(WATCHLIST, { mints: [], thresholds: {} }),
  setWatchlist: (w: Watchlist) => AsyncStorage.setItem(WATCHLIST, JSON.stringify(w)),
  getSnapshots: () => read<Record<string, Snapshot>>(SNAPSHOTS, {}),
  setSnapshots: (s: Record<string, Snapshot>) => AsyncStorage.setItem(SNAPSHOTS, JSON.stringify(s)),
  getLastRun: () => read<{ at: number; ok: boolean; alerts: number } | null>(LAST_RUN, null),
  setLastRun: (r: { at: number; ok: boolean; alerts: number }) => AsyncStorage.setItem(LAST_RUN, JSON.stringify(r)),
}
