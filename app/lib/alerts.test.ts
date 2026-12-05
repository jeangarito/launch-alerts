import { describe, expect, it } from 'vitest'
import { COOLDOWN_MS, evaluate, Snapshot } from '@/lib/alerts'
import type { TokenRow } from '@/lib/api'

const MINT = 'So11111111111111111111111111111111111111112'

function row({
  migrated = false,
  h1 = null as number | null,
  status = 'ok' as TokenRow['market_status'],
} = {}): TokenRow {
  const pool = {
    address: 'Pool1111111111111111111111111111111111111111',
    name: null,
    dex: migrated ? 'pumpswap' : 'pump-fun',
    created: null,
    price_usd: 0.0001,
    liquidity_usd: 20000,
    volume_usd: { m5: null, h1, h6: null, h24: null },
    price_change_pct: { m5: null, h1: null, h6: null, h24: null },
    trades_h1: null,
    trades_h24: null,
    buyers_h24: null,
    sellers_h24: null,
  }
  return {
    mint: MINT,
    ours: {
      symbol: 'TST',
      name: null,
      creator: null,
      created: null,
      sol_curve: true,
      block0_others_pct: 20,
      block0_bucket: '15%+',
      migrated,
      migrated_at: null,
    },
    market:
      status === 'ok'
        ? {
            name: null,
            symbol: 'TST',
            image_url: null,
            price_usd: 0.0001,
            fdv_usd: null,
            market_cap_usd: null,
            liquidity_usd: null,
            volume_usd_h24: null,
            pools: [pool],
            main_pool: pool,
            pumpswap_pool: migrated ? pool : null,
          }
        : null,
    market_status: status,
  }
}

const T0 = 1_765_000_000_000

describe('evaluate', () => {
  it('records the first check without alerting', () => {
    const { notes, snapshots } = evaluate([row({ migrated: true, h1: 1e6 })], {}, {}, T0)
    expect(notes).toEqual([])
    expect(snapshots[MINT]).toMatchObject({ migrated: true, volumeH1: 1e6 })
  })

  it('alerts once when a token migrates', () => {
    const prev = evaluate([row()], {}, {}, T0).snapshots
    const a = evaluate([row({ migrated: true })], prev, {}, T0 + 60_000)
    expect(a.notes.map((n) => n.kind)).toEqual(['migrated'])
    expect(a.notes[0].title).toBe('TST migrated to PumpSwap')
    expect(a.notes[0].body).toContain('sniped 15%+')
    expect(evaluate([row({ migrated: true })], a.snapshots, {}, T0 + 120_000).notes).toEqual([])
  })

  it('alerts when 1-hour volume crosses the threshold from below, with a cooldown', () => {
    const th = { [MINT]: 5000 }
    let s: Record<string, Snapshot> = evaluate([row({ h1: 1000 })], {}, th, T0).snapshots
    const up = evaluate([row({ h1: 6000 })], s, th, T0 + 1)
    expect(up.notes.map((n) => n.kind)).toEqual(['volume'])
    expect(up.notes[0].title).toBe('TST: $6.0k traded in 1 h')
    // stays above: no repeat
    expect(evaluate([row({ h1: 9000 })], up.snapshots, th, T0 + 2).notes).toEqual([])
    // dips and crosses again inside the cooldown: no repeat
    s = evaluate([row({ h1: 100 })], up.snapshots, th, T0 + 3).snapshots
    expect(evaluate([row({ h1: 7000 })], s, th, T0 + 4).notes).toEqual([])
    // after the cooldown it can alert again
    expect(evaluate([row({ h1: 7000 })], s, th, T0 + COOLDOWN_MS + 5).notes).toHaveLength(1)
  })

  it('does not fire or re-arm when market data is temporarily unavailable', () => {
    const th = { [MINT]: 5000 }
    const s = evaluate([row({ h1: 6000 })], {}, th, T0).snapshots
    const gap = evaluate([row({ status: 'unavailable' })], s, th, T0 + 1)
    expect(gap.notes).toEqual([])
    expect(gap.snapshots[MINT].volumeH1).toBe(6000)
    expect(evaluate([row({ h1: 6500 })], gap.snapshots, th, T0 + 2).notes).toEqual([])
  })
})
