import type { TokenRow } from '@/lib/api'
import { usd } from '@/lib/format'

/**
 * Alert rules, as pure functions so they are tested without a phone.
 *
 * For each followed token we keep a small snapshot of the last check. An alert fires on a CHANGE:
 *  - migrated:  the token was still on the bonding curve last time and has now moved to its PumpSwap pool
 *  - volume:    the 1-hour USD volume of its main pool crossed the user's threshold from below
 * A volume alert for the same token is not repeated within COOLDOWN_MS, so a token hovering around the line does not spam.
 * The first check of a token only records the snapshot (no alert for what was already true when you followed it).
 */

export const COOLDOWN_MS = 6 * 3600 * 1000
export const DEFAULT_THRESHOLD_USD = 10_000

export interface Snapshot {
  migrated: boolean
  volumeH1: number | null
  lastVolumeAlert: number | null
  checked: number
}

export interface AlertNote {
  mint: string
  kind: 'migrated' | 'volume'
  title: string
  body: string
}

export function isMigrated(row: TokenRow): boolean {
  return Boolean(row.ours?.migrated || row.market?.pumpswap_pool)
}

export function volumeH1(row: TokenRow): number | null {
  const pool = row.market?.pumpswap_pool ?? row.market?.main_pool
  return pool?.volume_usd?.h1 ?? null
}

function name(row: TokenRow) {
  return row.ours?.symbol || row.market?.symbol || `${row.mint.slice(0, 4)}…${row.mint.slice(-4)}`
}

export function evaluate(
  rows: TokenRow[],
  previous: Record<string, Snapshot>,
  thresholds: Record<string, number>,
  now: number,
): { notes: AlertNote[]; snapshots: Record<string, Snapshot> } {
  const notes: AlertNote[] = []
  const snapshots: Record<string, Snapshot> = {}
  for (const row of rows) {
    const prev = previous[row.mint]
    const migrated = isMigrated(row)
    const unavailable = row.market_status === 'unavailable'
    // market data missing this time: keep the old volume so a temporary outage does not re-arm or fire an alert
    const vol = unavailable ? (prev?.volumeH1 ?? null) : volumeH1(row)
    const snap: Snapshot = { migrated, volumeH1: vol, lastVolumeAlert: prev?.lastVolumeAlert ?? null, checked: now }
    if (prev) {
      if (migrated && !prev.migrated) {
        notes.push({
          mint: row.mint,
          kind: 'migrated',
          title: `${name(row)} migrated to PumpSwap`,
          body: row.ours?.block0_bucket
            ? `It left the bonding curve. Block 0: ${row.ours.block0_bucket === 'none' ? 'no sniping' : `sniped ${row.ours.block0_bucket}`}.`
            : 'It left the bonding curve and now trades in its PumpSwap pool.',
        })
      }
      const limit = thresholds[row.mint] ?? DEFAULT_THRESHOLD_USD
      const crossed = !unavailable && vol !== null && vol >= limit && (prev.volumeH1 === null || prev.volumeH1 < limit)
      const cooled = prev.lastVolumeAlert === null || now - prev.lastVolumeAlert >= COOLDOWN_MS
      if (crossed && cooled) {
        notes.push({
          mint: row.mint,
          kind: 'volume',
          title: `${name(row)}: ${usd(vol)} traded in 1 h`,
          body: `Above your ${usd(limit)} alert. Data from CoinGecko.`,
        })
        snap.lastVolumeAlert = now
      }
    }
    snapshots[row.mint] = snap
  }
  return { notes, snapshots }
}
