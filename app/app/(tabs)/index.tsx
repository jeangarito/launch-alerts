import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useEffect, useState } from 'react'
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { Badge, Card, CountUp, ErrorBox, HeroCard, Loading, ScreenBg, Wordmark } from '@/components/ui'
import { appStyles, colors } from '@/constants/app-styles'
import { api, MigrationRow, SurvivalContext } from '@/lib/api'
import { ago, launchBadge } from '@/lib/format'

const pctFmt = (n: number | null) => (n == null ? '—' : `${n.toFixed(1)}%`)

const LIMIT = 50

function Header({ ctx, count }: { ctx: SurvivalContext | null; count: number }) {
  const sniped = ctx?.by_bucket?.['15%+']?.alive_pct
  const clean = ctx?.by_bucket?.none?.alive_pct
  return (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <Wordmark />
      <Text style={appStyles.muted}>
        pump.fun tokens that just left the bonding curve for PumpSwap, seen by our on-chain recorder. Tap one for its
        CoinGecko pool data.
      </Text>
      {sniped != null && clean != null ? (
        <HeroCard>
          <Text style={[appStyles.h2, { color: colors.accent2 }]}>WHY BLOCK 0 MATTERS</Text>
          <View style={[appStyles.row, { justifyContent: 'space-around', paddingVertical: 4 }]}>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <CountUp value={sniped} format={pctFmt} style={{ color: colors.bad, fontSize: 34, fontWeight: '900' }} />
              <Text style={appStyles.muted}>sniped 15%+</Text>
            </View>
            <Text style={{ color: colors.muted, fontSize: 18, fontWeight: '800' }}>vs</Text>
            <View style={{ alignItems: 'center', gap: 2 }}>
              <CountUp value={clean} format={pctFmt} style={{ color: colors.good, fontSize: 34, fontWeight: '900' }} />
              <Text style={appStyles.muted}>no sniping</Text>
            </View>
          </View>
          <Text style={appStyles.text}>
            still traded ${ctx!.threshold_usd.toLocaleString('en-US')}+ a day, {ctx!.day} days after migrating.
          </Text>
          <Text style={[appStyles.muted, { fontSize: 11 }]}>
            Correlation, not cause · our recorder + daily pool volume from CoinGecko
          </Text>
        </HeroCard>
      ) : null}
      {count > 0 ? (
        <Text style={[appStyles.h2, { marginTop: 4 }]}>
          <Text style={{ color: colors.accent }}>●</Text>{' '}
          {count >= LIMIT ? `Latest ${count} migrations` : `${count} migrated in the last 6 h`}
        </Text>
      ) : null}
    </View>
  )
}

// `now` is a prop on purpose: rows are memoized, so a Date.now() inside would freeze the "ago" text.
function Row({ t, index, now }: { t: MigrationRow; index: number; now: number }) {
  const badge = launchBadge(t)
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: t.mint } })}
      accessibilityRole="button"
      style={({ pressed }) => pressed && { transform: [{ scale: 0.98 }] }}
    >
      <Card style={{ marginBottom: 8, paddingLeft: 18 }} tone={badge.tone} index={index}>
        <View style={appStyles.between}>
          <Text style={[appStyles.h2, { fontSize: 17 }]} numberOfLines={1}>
            {t.symbol || `${t.mint.slice(0, 4)}…${t.mint.slice(-4)}`}
          </Text>
          <Text style={appStyles.muted}>{t.migrated_at ? ago(t.migrated_at, now) : ''}</Text>
        </View>
        <View style={appStyles.row}>
          <Badge tone={badge.tone} label={badge.label} pulse={badge.pulse} />
          {t.sol_curve === false ? <Badge tone="muted" label="non-SOL curve" /> : null}
        </View>
      </Card>
    </Pressable>
  )
}

export default function MigratedScreen() {
  const q = useQuery({ queryKey: ['migrations'], queryFn: () => api.migrations(6), refetchInterval: 60_000 })
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 10_000)
    return () => clearInterval(id)
  }, [])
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
  const tokens = q.data?.tokens ?? []
  return (
    <ScreenBg>
      <FlatList
        contentContainerStyle={appStyles.scroll}
        data={tokens}
        keyExtractor={(t) => t.mint}
        ListHeaderComponent={<Header ctx={q.data?.context ?? null} count={tokens.length} />}
        ListEmptyComponent={<Text style={appStyles.muted}>No migrations in the last 6 hours.</Text>}
        extraData={now}
        renderItem={({ item, index }) => <Row t={item} index={index} now={now} />}
        refreshControl={
          <RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.accent} />
        }
      />
    </ScreenBg>
  )
}
