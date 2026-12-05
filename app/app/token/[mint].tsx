import { useQuery } from '@tanstack/react-query'
import { Stack, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { Linking, Pressable, ScrollView, Text, View } from 'react-native'
import { Attribution, Badge, Button, Card, ErrorBox, Loading, Stat, VolumeBars } from '@/components/ui'
import { appStyles, colors } from '@/constants/app-styles'
import { useWatchlist } from '@/features/watchlist/watchlist-provider'
import { isMigrated } from '@/lib/alerts'
import { api, isMint, Pool } from '@/lib/api'
import { ago, block0Sentence, bucketLabel, bucketTone, pct, poolSentence, usd } from '@/lib/format'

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
    <Card>
      <View style={appStyles.between}>
        <Text style={appStyles.h2}>Volume</Text>
        <View style={appStyles.row}>
          {TFS.map((x) => (
            <Pressable key={x.tf} onPress={() => setTf(x.tf)} accessibilityRole="button">
              <Text style={[appStyles.muted, x.tf === tf && { color: colors.accent, fontWeight: '700' }]}>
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
  return (
    <Card>
      <Text style={appStyles.h2}>Alerts for this token</Text>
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
        <Button title="Follow & alert me" onPress={() => follow(mint)} testID="follow" />
      )}
    </Card>
  )
}

export default function TokenScreen() {
  const { mint } = useLocalSearchParams<{ mint: string }>()
  const ok = typeof mint === 'string' && isMint(mint)
  const q = useQuery({
    queryKey: ['tokens', [mint]],
    queryFn: () => api.tokens([mint!]),
    enabled: ok,
    refetchInterval: 60_000,
  })
  if (!ok) return <Text style={[appStyles.text, { padding: 16 }]}>Invalid token address</Text>
  if (q.isLoading) return <Loading />
  if (q.error && !q.data)
    return (
      <View style={appStyles.scroll}>
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      </View>
    )
  const row = q.data!.tokens[0]
  const m = row.market
  const pool = m?.pumpswap_pool ?? m?.main_pool ?? null
  const name = row.ours?.symbol || m?.symbol || `${mint.slice(0, 4)}…${mint.slice(-4)}`
  return (
    <ScrollView contentContainerStyle={appStyles.scroll}>
      <Stack.Screen options={{ title: name }} />
      <View style={appStyles.stack}>
        <Text style={appStyles.title}>{m?.name || row.ours?.name || name}</Text>
        <Text style={appStyles.mono} selectable>
          {mint}
        </Text>
        <View style={[appStyles.row, { flexWrap: 'wrap' }]}>
          <Badge tone={isMigrated(row) ? 'good' : 'muted'} label={isMigrated(row) ? 'On PumpSwap' : 'Bonding curve'} />
          <Badge tone={bucketTone(row.ours?.block0_bucket)} label={bucketLabel(row.ours?.block0_bucket)} />
        </View>
      </View>

      <Card>
        <Text style={appStyles.h2}>Launch (our on-chain recorder)</Text>
        <Text style={appStyles.text}>{block0Sentence(row.ours, q.data!.context)}</Text>
        {row.ours ? (
          <Text style={appStyles.muted}>
            Created {ago(row.ours.created)}
            {row.ours.migrated_at ? ` · migrated ${ago(row.ours.migrated_at)}` : ''}
          </Text>
        ) : null}
      </Card>

      <Card>
        <Text style={appStyles.h2}>Market (CoinGecko onchain)</Text>
        {m ? (
          <>
            <Text style={appStyles.text}>{poolSentence(pool)}</Text>
            <View style={[appStyles.row, { flexWrap: 'wrap', rowGap: 12 }]}>
              <Stat label="Price" value={usd(m.price_usd)} />
              <Stat label="FDV" value={usd(m.fdv_usd)} />
              <Stat label="Liquidity" value={usd(pool?.liquidity_usd ?? m.liquidity_usd)} />
              <Stat label="Volume 24 h" value={usd(pool?.volume_usd?.h24 ?? m.volume_usd_h24)} />
              <Stat
                label="Price 1 h"
                value={pct(pool?.price_change_pct?.h1)}
                tone={(pool?.price_change_pct?.h1 ?? 0) >= 0 ? 'good' : 'bad'}
              />
              <Stat
                label="Price 24 h"
                value={pct(pool?.price_change_pct?.h24)}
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
  )
}
