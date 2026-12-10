import type { Block0Bucket, OurFacts, Pool, SurvivalContext } from '@/lib/api'

export function usd(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  const a = Math.abs(n)
  if (a >= 1e9) return `$${(n / 1e9).toFixed(2)}B`
  if (a >= 1e6) return `$${(n / 1e6).toFixed(2)}M`
  if (a >= 1e3) return `$${(n / 1e3).toFixed(1)}k`
  if (a >= 1) return `$${n.toFixed(0)}`
  if (a === 0) return '$0'
  // tiny memecoin prices: keep 3 significant digits
  return `$${n.toPrecision(3)}`
}

export function pct(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  return `${n > 0 ? '+' : ''}${n.toFixed(Math.abs(n) >= 10 ? 0 : 1)}%`
}

export function ago(iso: string | null | undefined, now = Date.now()): string {
  if (!iso) return '—'
  const s = Math.max(0, (now - Date.parse(iso)) / 1000)
  if (s < 90) return `${Math.round(s)}s ago`
  if (s < 5400) return `${Math.round(s / 60)} min ago`
  if (s < 172800) return `${Math.round(s / 3600)} h ago`
  return `${Math.round(s / 86400)} days ago`
}

export type Tone = 'good' | 'warn' | 'bad' | 'muted'

export function bucketTone(b: Block0Bucket | null | undefined): Tone {
  if (b === '15%+') return 'bad'
  if (b === '5-15%') return 'warn'
  if (b === 'none' || b === '0-5%') return 'good'
  return 'muted'
}

export function bucketLabel(b: Block0Bucket | null | undefined): string {
  if (!b) return 'Block 0: unknown'
  if (b === 'none') return 'No block-0 sniping'
  return `Sniped ${b} in block 0`
}

/** Seconds from creation to migration when both are known, else null. */
export function curveSeconds(f: Partial<OurFacts> | null | undefined): number | null {
  if (!f?.created || !f.migrated_at) return null
  const s = (Date.parse(f.migrated_at) - Date.parse(f.created)) / 1000
  return Number.isFinite(s) && s >= 0 ? s : null
}

/** The launch badge for a token: block-0 bucket when measured, otherwise say why it is not. */
export function launchBadge(f: Partial<OurFacts> | null | undefined): { label: string; tone: Tone; pulse: boolean } {
  const b = f?.block0_bucket
  if (b) return { label: bucketLabel(b), tone: bucketTone(b), pulse: b === '15%+' }
  if (!f || (!f.created && !f.symbol)) return { label: 'Launch not recorded by us', tone: 'muted', pulse: false }
  const s = curveSeconds(f)
  if (s !== null && s <= 60)
    return { label: `Curve bought out ${Math.max(1, Math.round(s))}s after launch`, tone: 'bad', pulse: true }
  return { label: 'Block 0: not measured yet', tone: 'muted', pulse: false }
}

/** Plain-words explanation of block 0 for one token, with the measured survival rates when the server has them. */
export function block0Sentence(ours: OurFacts | null, ctx: SurvivalContext | null): string {
  if (!ours) return 'Our recorder has not seen this token (it may be older than our data or not a pump.fun launch).'
  const b = ours.block0_bucket
  if (!b || ours.block0_others_pct === null) {
    const s = curveSeconds(ours)
    if (s !== null && s <= 60)
      return `The whole bonding curve was bought ${Math.max(1, Math.round(s))} seconds after launch, so it migrated almost at once: a launch bought out by a few wallets, not by the public.`
    if (!ours.created) return 'Block 0 is unknown: our recorder did not see this token being created.'
    return 'Block 0 is not measured yet for this token (our numbers are written about 20 minutes after creation).'
  }
  const p = ours.block0_others_pct
  const head =
    b === 'none'
      ? 'Nobody but the creator bought in the very first block (block 0).'
      : `Other wallets bought ${p.toFixed(1)}% of the supply in the very first block (block 0), before most people could see it.`
  const row = ctx?.by_bucket?.[b]
  const none = ctx?.by_bucket?.none
  if (ctx && row?.alive_pct != null && none?.alive_pct != null && b !== 'none') {
    return `${head} Of migrated tokens like this, ${row.alive_pct}% still traded $${ctx.threshold_usd.toLocaleString('en-US')}+ a day ${ctx.day} days after migrating, vs ${none.alive_pct}% with no block-0 sniping.`
  }
  if (ctx && row?.alive_pct != null) {
    return `${head} Of migrated tokens like this, ${row.alive_pct}% still traded $${ctx.threshold_usd.toLocaleString('en-US')}+ a day ${ctx.day} days after migrating.`
  }
  return head
}

export function poolSentence(pool: Pool | null | undefined): string {
  if (!pool) return 'No pool data on CoinGecko yet.'
  const v1 = pool.volume_usd?.h1
  const t1 = pool.trades_h1
  const where =
    pool.dex === 'pumpswap'
      ? 'PumpSwap pool'
      : pool.dex === 'pump-fun'
        ? 'pump.fun bonding curve'
        : `${pool.dex ?? 'pool'}`
  const traded =
    v1 === null || v1 === undefined
      ? 'no volume data for the last hour'
      : v1 === 0
        ? 'no trades in the last hour'
        : `${usd(v1)} traded in the last hour${t1 ? ` (${t1} trades)` : ''}`
  return `${where}: ${usd(pool.liquidity_usd)} liquidity, ${traded}, price ${pct(pool.price_change_pct?.h1)} in 1 h.`
}
