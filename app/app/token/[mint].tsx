import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { Attribution, Badge, Button, Card, ErrorBox, Loading, ScreenBg, Stat, VolumeBars } from '@/components/ui'
import { appStyles, colors } from '@/constants/app-styles'
import { useWatchlist } from '@/features/watchlist/watchlist-provider'
import { isMigrated } from '@/lib/alerts'
import { api, isMint, MigrationRow, MigrationsResponse, OurFacts, Pool } from '@/lib/api'
import { ago, block0Sentence, launchBadge, pct, poolSentence, usd } from '@/lib/format'

const PRESETS = [1_000, 10_000, 50_000, 250_000]
const TFS = [
  { tf: 'minute', label: '6 h' },
  { tf: 'hour', label: '2 days' },
  { tf: 'day', label: '30 days' },
] as const

function Chart({ pool }: { pool: Pool }) {
  const [tf, setTf] = useState<(typeof TFS)[number]['tf']>('hour')
  const q = useQuery({ queryKey: ['ohlcv', pool.address, tf], queryFn: () => api.ohlcv(pool.address, tf) })
  return (
    <Card index={3}>
      <View style={appStyles.between}>
        <Text style={[appStyles.h2, { color: colors.accent2 }]}>Volume</Text>
        <View style={appStyles.row}>
          {TFS.map((x) => (
            <Pressable
              key={x.tf}
              onPress={() => setTf(x.tf)}
              accessibilityRole="button"
              style={[
                { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
                x.tf === tf && { backgroundColor: `${colors.accent}26` },
              ]}
            >
              <Text style={[appStyles.muted, x.tf === tf && { color: colors.accent, fontWeight: '800' }]}>
                {x.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>
      {q.data ? (
        <VolumeBars candles={q.data.candles} />
      ) : q.error ? (
        <Text style={appStyles.muted}>Chart unavailable right now</Text>
      ) : (
        <Loading />
      )}
      <Attribution />
    </Card>
  )
}

function FollowCard({ mint }: { mint: string }) {
  const { isFollowed, follow, unfollow, thresholdOf, setThreshold } = useWatchlist()
  const followed = isFollowed(mint)
  const [error, setError] = useState<string | null>(null)
  return (
    <Card index={4} tone="warn" style={{ paddingLeft: 18 }}>
      <Text style={[appStyles.h2, { color: colors.warn }]}>Alerts for this token</Text>
      {followed ? (
        <View style={appStyles.stack}>
          <Text style={appStyles.muted}>Notify me when it migrates, or when 1-hour volume goes above:</Text>
          <View style={[appStyles.row, { flexWrap: 'wrap' }]}>
            {PRESETS.map((p) => (
              <Pressable
                key={p}
                onPress={() => setThreshold(mint, p)}
                accessibilityRole="button"
                style={[appStyles.buttonGhost, thresholdOf(mint) === p && { borderColor: colors.accent }]}
              >
                <Text style={[appStyles.buttonGhostText, thresholdOf(mint) === p && { color: colors.accent }]}>
                  {usd(p)}
                </Text>
              </Pressable>
            ))}
          </View>
          <Button ghost title="Stop following" onPress={() => unfollow(mint)} />
        </View>
      ) : (
        <Button
          title="Follow & alert me"
          onPress={() => follow(mint).catch((e) => setError(String(e?.message ?? e)))}
          testID="follow"
        />
      )}
      {error ? <Text style={[appStyles.muted, { color: colors.bad }]}>{error}</Text> : null}
    </Card>
  )
}

function factsFromList(t: MigrationRow): OurFacts {
  return {
    symbol: t.symbol ?? null,
    name: t.name ?? null,
    creator: t.creator ?? null,
    created: t.created ?? null,
    sol_curve: t.sol_curve ?? null,
    block0_others_pct: t.block0_others_pct ?? null,
    block0_bucket: t.block0_bucket ?? null,
    migrated: true,
    migrated_at: t.migrated_at ?? null,
  }
}

export default function TokenScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const ok = typeof mint === 'string' && isMint(mint)
  // The same token as seen in the "Just migrated" list a moment ago, if the token request has no launch facts for it.
  const listed = useQueryClient()
    .getQueryData<MigrationsResponse>(['migrations'])
    ?.tokens.find((t) => t.mint === mint)
  const q = useQuery({
    queryKey: ['tokens', [mint]],
    queryFn: () => api.tokens([mint!]),
    enabled: ok,
    refetchInterval: 60_000,
  })
  if (!ok)
    return (
      <ScreenBg>
        <Text style={[appStyles.text, { padding: 16 }]}>Invalid token address</Text>
      </ScreenBg>
    )
  if (q.isLoading)
    return (
      <ScreenBg>
        <Loading />
      </ScreenBg>
    )
  if (q.error && !q.data)
    return (
      <ScreenBg>
        <View style={appStyles.scroll}>
          <ErrorBox error={q.error} onRetry={() => q.refetch()} />
        </View>
      </ScreenBg>
    )
  const fetched = q.data?.tokens.find((t) => t.mint === mint) ?? q.data?.tokens[0]
  const row = fetched && !fetched.ours && listed?.created ? { ...fetched, ours: factsFromList(listed) } : fetched
  if (!row)
    return (
      <ScreenBg>
        <View style={appStyles.scroll}>
          <ErrorBox error={new Error('No data for this token right now')} onRetry={() => q.refetch()} />
        </View>
      </ScreenBg>
    )
  const m = row.market
  const badge = launchBadge(row.ours)
  const pool = m?.pumpswap_pool ?? m?.main_pool ?? null
  const name = row.ours?.symbol || m?.symbol || `${mint.slice(0, 4)}…${mint.slice(-4)}`
  return (
    <ScreenBg>
      <ScrollView contentContainerStyle={appStyles.scroll}>
        <Stack.Screen options={{ title: name, headerStyle: { backgroundColor: colors.bgTop } }} />
        <View style={appStyles.stack}>
          <Text style={[appStyles.title, { fontSize: 28 }]}>{m?.name || row.ours?.name || name}</Text>
          <Text style={appStyles.mono} selectable>
            {mint}
          </Text>
          <View style={[appStyles.row, { flexWrap: 'wrap' }]}>
            <Badge
              tone={isMigrated(row) ? 'good' : 'muted'}
              label={isMigrated(row) ? 'On PumpSwap' : 'Bonding curve'}
            />
            <Badge tone={badge.tone} label={badge.label} pulse={badge.pulse} />
          </View>
        </View>

        <Card tone={badge.tone} index={1} style={{ paddingLeft: 18 }}>
          <Text style={[appStyles.h2, { color: colors.purple }]}>Launch · our on-chain recorder</Text>
          <Text style={appStyles.text}>{block0Sentence(row.ours, q.data!.context)}</Text>
          {row.ours ? (
            <Text style={appStyles.muted}>
              Created {ago(row.ours.created)}
              {row.ours.migrated_at ? ` · migrated ${ago(row.ours.migrated_at)}` : ''}
            </Text>
          ) : null}
        </Card>

        <Card tone="good" index={2} style={{ paddingLeft: 18 }}>
          <Text style={[appStyles.h2, { color: colors.accent }]}>Market · CoinGecko onchain</Text>
          {m ? (
            <>
              <Text style={appStyles.text}>{poolSentence(pool)}</Text>
              <View style={[appStyles.row, { flexWrap: 'wrap', rowGap: 12 }]}>
                <Stat label="Price" value={usd(m.price_usd)} />
                <Stat label="FDV" number={m.fdv_usd} format={usd} />
                <Stat label="Liquidity" number={pool?.liquidity_usd ?? m.liquidity_usd} format={usd} />
                <Stat label="Volume 24 h" number={pool?.volume_usd?.h24 ?? m.volume_usd_h24} format={usd} />
                <Stat
                  label="Price 1 h"
                  number={pool?.price_change_pct?.h1}
                  format={pct}
                  tone={(pool?.price_change_pct?.h1 ?? 0) >= 0 ? 'good' : 'bad'}
                />
                <Stat
                  label="Price 24 h"
                  number={pool?.price_change_pct?.h24}
                  format={pct}
                  tone={(pool?.price_change_pct?.h24 ?? 0) >= 0 ? 'good' : 'bad'}
                />
                <Stat label="Trades 24 h" value={pool?.trades_h24?.toLocaleString('en-US') ?? '—'} />
                <Stat
                  label="Buyers / sellers 24 h"
                  value={pool?.buyers_h24 != null ? `${pool.buyers_h24} / ${pool.sellers_h24 ?? '—'}` : '—'}
                />
              </View>
              {pool ? (
                <Pressable
                  onPress={() => Linking.openURL(`https://www.geckoterminal.com/solana/pools/${pool.address}`)}
                  accessibilityRole="link"
                >
                  <Text style={[appStyles.muted, { color: colors.accent }]}>Open pool on GeckoTerminal ↗</Text>
                </Pressable>
              ) : null}
            </>
          ) : (
            <Text style={appStyles.muted}>
              {row.market_status === 'not_listed'
                ? 'CoinGecko does not list this token yet (very new tokens can take a few minutes).'
                : `Market data unavailable right now${q.data!.market_error ? `: ${q.data!.market_error}` : ''}.`}
            </Text>
          )}
          <Attribution />
        </Card>

        {pool ? <Chart pool={pool} /> : null}
        <FollowCard mint={mint} />
      </ScrollView>
    </ScreenBg>
  )
}
