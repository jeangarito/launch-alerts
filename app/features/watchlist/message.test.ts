import { describe, expect, it } from 'vitest'
import { buildWatchlistMessage, signatureFromSignedPayload, toBase58 } from '@/features/watchlist/message'

const W = 'GsbwXfJraMomNxBcjK9jJ3YuPBQTd7pTvbwEfJvvZoP1'
const M1 = 'So11111111111111111111111111111111111111112'
const AT = new Date('2026-12-08T12:00:00.123Z')

describe('watchlist message', () => {
  // These exact strings are also produced by server/launch_alerts/watchlist.py build_message(): keep them in sync.
  it('save message matches the server format', () => {
    expect(buildWatchlistMessage('save', W, [M1], AT)).toBe(
      `Launch Alerts: save my watchlist\nWallet: ${W}\nTokens: ${M1}\nIssued: 2026-12-08T12:00:00Z`,
    )
  })

  it('load message has no Tokens line', () => {
    expect(buildWatchlistMessage('load', W, [M1], AT)).toBe(
      `Launch Alerts: load my watchlist\nWallet: ${W}\nIssued: 2026-12-08T12:00:00Z`,
    )
  })

  it('takes the last 64 bytes of a signed payload', () => {
    const msg = new Uint8Array([1, 2, 3])
    const sig = new Uint8Array(64).fill(7)
    expect(signatureFromSignedPayload(new Uint8Array([...msg, ...sig]), msg)).toEqual(sig)
    expect(signatureFromSignedPayload(sig, msg)).toEqual(sig)
    expect(() => signatureFromSignedPayload(new Uint8Array(10), msg)).toThrow()
  })

  it('encodes base58', () => {
    expect(toBase58(new Uint8Array(32))).toBe('11111111111111111111111111111111')
  })
})
