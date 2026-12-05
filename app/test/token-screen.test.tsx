import { fireEvent } from '@testing-library/react-native'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { renderWithProviders } from '@/test/test-utils'

const MINT = 'So11111111111111111111111111111111111111112'
const POOL = 'Hg5ZLqQrjgL3nqGrXaEjBu3tRmKoy8gQLtyLcQQyxkFZ'

const state = vi.hoisted(() => ({ followed: [] as string[], tokens: vi.fn(), ohlcv: vi.fn() }))

vi.mock('expo-router', () => ({
  useLocalSearchParams: () => ({ mint: 'So11111111111111111111111111111111111111112' }),
  Stack: { Screen: () => null },
}))

vi.mock('@/lib/api', async (orig) => ({
  ...(await orig<typeof import('@/lib/api')>()),
  api: { tokens: state.tokens, ohlcv: state.ohlcv },
}))

vi.mock('@/features/watchlist/watchlist-provider', () => ({
  useWatchlist: () => ({
    isFollowed: (m: string) => state.followed.includes(m),
    follow: vi.fn(async (m: string) => void state.followed.push(m)),
    unfollow: vi.fn(),
    thresholdOf: () => 10000,
    setThreshold: vi.fn(),
  }),
}))

const pool = {
  address: POOL,
  name: 'TST / SOL',
  dex: 'pumpswap',
  created: null,
  price_usd: 0.0001,
  liquidity_usd: 25000,
  volume_usd: { m5: 10, h1: 1200, h6: 9000, h24: 45000 },
  price_change_pct: { m5: 0, h1: -3, h6: 10, h24: 50 },
  trades_h1: 15,
  trades_h24: 500,
  buyers_h24: 120,
  sellers_h24: 90,
}

function response(marketStatus: 'ok' | 'not_listed' = 'ok') {
  return {
    tokens: [
      {
        mint: MINT,
        ours: {
          symbol: 'TST',
          name: 'Test',
          creator: null,
          created: null,
          sol_curve: true,
          block0_others_pct: 20,
          block0_bucket: '15%+',
          migrated: true,
          migrated_at: null,
        },
        market:
          marketStatus === 'ok'
            ? {
                name: 'Test Token',
                symbol: 'TST',
                image_url: null,
                price_usd: 0.0001,
                fdv_usd: 100000,
                market_cap_usd: null,
                liquidity_usd: 25000,
                volume_usd_h24: 45000,
                pools: [pool],
                main_pool: pool,
                pumpswap_pool: pool,
              }
            : null,
        market_status: marketStatus,
      },
    ],
    context: {
      day: 7,
      threshold_usd: 1000,
      by_bucket: {
        none: { tokens: 1, alive_pct: 7.8 },
        '0-5%': { tokens: 1, alive_pct: 6 },
        '5-15%': { tokens: 1, alive_pct: 4 },
        '15%+': { tokens: 1, alive_pct: 1.8 },
      },
      generated_utc: null,
      meaning: '',
      source: '',
    },
    market_error: null,
    attribution: 'Data provided by CoinGecko (https://www.coingecko.com/en/api)',
  }
}

describe('TokenScreen', () => {
  beforeEach(() => {
    state.followed = []
    state.tokens.mockReset().mockResolvedValue(response())
    state.ohlcv
      .mockReset()
      .mockResolvedValue({ pool: POOL, tf: 'hour', candles: [[1, 1, 1, 1, 1, 100]], attribution: '' })
  })

  it('shows our block-0 facts, CoinGecko pool data and the attribution', async () => {
    const { default: TokenScreen } = await import('@/app/token/[mint]')
    const screen = await renderWithProviders(<TokenScreen />)
    expect(await screen.findByText('Test Token')).toBeTruthy()
    expect(screen.getByText(/bought 20.0% of the supply in the very first block/)).toBeTruthy()
    expect(screen.getByText(/1.8% still traded \$1,000\+/)).toBeTruthy()
    expect(
      screen.getByText(/PumpSwap pool: \$25.0k liquidity, \$1.2k traded in the last hour \(15 trades\)/),
    ).toBeTruthy()
    expect(screen.getAllByText(/provided by CoinGecko/).length).toBeGreaterThan(0)
    expect(state.tokens).toHaveBeenCalledWith([MINT])
  })

  it('says so when CoinGecko does not list the token yet', async () => {
    state.tokens.mockResolvedValue(response('not_listed'))
    const { default: TokenScreen } = await import('@/app/token/[mint]')
    const screen = await renderWithProviders(<TokenScreen />)
    expect(await screen.findByText(/does not list this token yet/)).toBeTruthy()
  })

  it('follows the token', async () => {
    const { default: TokenScreen } = await import('@/app/token/[mint]')
    const screen = await renderWithProviders(<TokenScreen />)
    await fireEvent.press(await screen.findByTestId('follow'))
    expect(state.followed).toEqual([MINT])
  })
})
