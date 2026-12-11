import { AppConfig } from '@/constants/app-config'

/** Shapes returned by the Launch Alerts server routes (/v1/alerts/*). See server/launch_alerts/router.py. */

export type Block0Bucket = 'none' | '0-5%' | '5-15%' | '15%+'

export interface OurFacts {
  symbol: string | null
  name: string | null
  creator: string | null
  created: string | null
  sol_curve: boolean | null
  block0_others_pct: number | null
  block0_bucket: Block0Bucket | null
  migrated: boolean
  migrated_at: string | null
}

export interface Pool {
  address: string
  name: string | null
  dex: string | null
  created: string | null
  price_usd: number | null
  liquidity_usd: number | null
  volume_usd: { m5: number | null; h1: number | null; h6: number | null; h24: number | null }
  price_change_pct: { m5: number | null; h1: number | null; h6: number | null; h24: number | null }
  trades_h1: number | null
  trades_h24: number | null
  buyers_h24: number | null
  sellers_h24: number | null
}

export interface Market {
  name: string | null
  symbol: string | null
  image_url: string | null
  price_usd: number | null
  fdv_usd: number | null
  market_cap_usd: number | null
  liquidity_usd: number | null
  volume_usd_h24: number | null
  pools: Pool[]
  main_pool: Pool | null
  pumpswap_pool: Pool | null
}

export interface SurvivalContext {
  day: number
  threshold_usd: number
  by_bucket: Record<Block0Bucket, { tokens: number | null; alive_pct: number | null }>
  generated_utc: string | null
  meaning: string
  source: string
}

export interface TokenRow {
  mint: string
  ours: OurFacts | null
  market: Market | null
  market_status: 'ok' | 'not_listed' | 'unavailable'
}

export interface TokensResponse {
  tokens: TokenRow[]
  context: SurvivalContext | null
  market_error: string | null
  attribution: string
}

export type MigrationRow = Partial<OurFacts> & { mint: string }

export interface MigrationsResponse {
  tokens: MigrationRow[]
  context: SurvivalContext | null
}

export type Candle = [number, number | null, number | null, number | null, number | null, number | null]

export interface OhlcvResponse {
  pool: string
  tf: 'minute' | 'hour' | 'day'
  candles: Candle[]
  attribution: string
}

export interface WatchlistResponse {
  wallet: string
  tokens: string[]
  saved: boolean
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

type Fetch = typeof fetch

// The host that answered last: try it first next time.
let preferred = 0

const ROUNDS = 2
const RETRY_DELAY_MS = 1500

/**
 * Tries each server name in turn when the request cannot reach it (DNS, TLS, no connection), then all of them once more after
 * a short pause: right after the wallet hands control back, Android can refuse the app's first network call. HTTP errors are
 * final (the server answered).
 */
async function call<T>(path: string, init?: RequestInit, fetchImpl: Fetch = fetch): Promise<T> {
  const urls = AppConfig.apiUrls
  let firstError: unknown
  for (let round = 0; round < ROUNDS; round++) {
    if (round > 0) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS))
    for (let k = 0; k < urls.length; k++) {
      const i = (preferred + k) % urls.length
      try {
        const out = await callOne<T>(urls[i], path, init, fetchImpl)
        preferred = i
        return out
      } catch (e) {
        if (e instanceof ApiError) throw e
        firstError ??= e
      }
    }
  }
  const why = firstError instanceof Error ? firstError.message : String(firstError)
  throw new Error(
    `Could not reach the server. Check the internet connection (and Private DNS in Android settings). ${why}`,
  )
}

async function callOne<T>(base: string, path: string, init: RequestInit | undefined, fetchImpl: Fetch): Promise<T> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 15_000)
  try {
    const res = await fetchImpl(`${base}${path}`, {
      ...init,
      headers: { accept: 'application/json', ...(init?.body ? { 'content-type': 'application/json' } : {}) },
      signal: controller.signal,
    })
    const body = await res.json().catch(() => null)
    if (!res.ok) {
      const detail = body && typeof body.detail === 'string' ? body.detail : `Server answered ${res.status}`
      throw new ApiError(detail, res.status)
    }
    return body as T
  } finally {
    clearTimeout(timer)
  }
}

export const api = {
  migrations: (hours = 6, f?: Fetch) =>
    call<MigrationsResponse>(`/v1/alerts/migrations?hours=${hours}&limit=50`, undefined, f),
  tokens: (mints: string[], f?: Fetch): Promise<TokensResponse> => {
    const valid = mints.filter(isMint)
    // An empty list is not an error: answer locally instead of asking the server for 0 tokens.
    if (valid.length === 0) return Promise.resolve({ tokens: [], context: null, market_error: null, attribution: '' })
    return call<TokensResponse>(`/v1/alerts/tokens?mints=${valid.map(encodeURIComponent).join(',')}`, undefined, f)
  },
  ohlcv: (pool: string, tf: 'minute' | 'hour' | 'day' = 'hour', f?: Fetch) =>
    call<OhlcvResponse>(`/v1/alerts/ohlcv/${encodeURIComponent(pool)}?tf=${tf}`, undefined, f),
  watchlist: (message: string, signature: string, f?: Fetch) =>
    call<WatchlistResponse>(
      '/v1/alerts/watchlist',
      { method: 'POST', body: JSON.stringify({ message, signature }) },
      f,
    ),
}

const MINT_RX = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/

export function isMint(s: string) {
  return MINT_RX.test(s.trim())
}

/** Pulls a mint out of whatever the user pasted: a bare address, a pump.fun / GeckoTerminal / Solscan link. */
export function extractMint(text: string): string | null {
  const parts = text.trim().split(/[\s/?#=&]+/)
  for (let i = parts.length - 1; i >= 0; i--) {
    if (MINT_RX.test(parts[i])) return parts[i]
  }
  return null
}
