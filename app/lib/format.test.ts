import { describe, expect, it } from 'vitest'
import { extractMint } from '@/lib/api'
import { block0Sentence, pct, usd } from '@/lib/format'

const M = '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr'
const ctx = {
  day: 7,
  threshold_usd: 1000,
  by_bucket: {
    none: { tokens: 300, alive_pct: 7.8 },
    '0-5%': { tokens: 100, alive_pct: 6 },
    '5-15%': { tokens: 100, alive_pct: 4 },
    '15%+': { tokens: 100, alive_pct: 1.8 },
  },
  generated_utc: null,
  meaning: '',
  source: '',
}
const ours = {
  symbol: 'X',
  name: null,
  creator: null,
  created: null,
  sol_curve: true,
  block0_others_pct: 22.5,
  block0_bucket: '15%+' as const,
  migrated: true,
  migrated_at: null,
}

describe('format', () => {
  it('formats USD for memecoins', () => {
    expect(usd(1234567)).toBe('$1.23M')
    expect(usd(15300)).toBe('$15.3k')
    expect(usd(0.0000123)).toBe('$0.0000123')
    expect(usd(null)).toBe('—')
    expect(pct(-3.21)).toBe('-3.2%')
    expect(pct(42)).toBe('+42%')
  })

  it('explains block 0 in plain words with measured survival', () => {
    const s = block0Sentence(ours, ctx)
    expect(s).toContain('22.5% of the supply')
    expect(s).toContain('1.8% still traded $1,000+')
    expect(s).toContain('vs 7.8% with no block-0 sniping')
  })

  it('never invents block 0 when the creation was not seen', () => {
    expect(block0Sentence({ ...ours, block0_bucket: null, block0_others_pct: null }, ctx)).toMatch(/unknown/)
    expect(block0Sentence(null, ctx)).toMatch(/has not seen/)
  })

  it('extracts a mint from links', () => {
    expect(extractMint(`https://pump.fun/coin/${M}`)).toBe(M)
    expect(extractMint(`https://www.geckoterminal.com/solana/tokens/${M}?x=1`)).toBe(M)
    expect(extractMint(`  ${M} `)).toBe(M)
    expect(extractMint('hello')).toBeNull()
  })
})
