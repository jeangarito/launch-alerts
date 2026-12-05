import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { FlatList, Pressable, RefreshControl, Text, View } from 'react-native'
import { Badge, Card, ErrorBox, Loading } from '@/components/ui'
import { appStyles, colors } from '@/constants/app-styles'
import { api, MigrationRow, SurvivalContext } from '@/lib/api'
import { ago, bucketLabel, bucketTone } from '@/lib/format'

function Header({ ctx }: { ctx: SurvivalContext | null }) {
  const sniped = ctx?.by_bucket?.['15%+']?.alive_pct
  const clean = ctx?.by_bucket?.none?.alive_pct
  return (
    <View style={{ gap: 12, marginBottom: 12 }}>
      <Text style={appStyles.muted}>
        pump.fun tokens that just left the bonding curve for PumpSwap, seen by our on-chain recorder. Tap one for its
        CoinGecko pool data.
      </Text>
      {sniped != null && clean != null ? (
        <Card>
          <Text style={appStyles.h2}>Why block 0 matters</Text>
          <Text style={appStyles.text}>
            Heavily sniped launches (15%+ bought in block 0) still traded ${ctx!.threshold_usd.toLocaleString('en-US')}+
            a day {ctx!.day} days after migrating{' '}
            <Text style={{ color: colors.bad, fontWeight: '700' }}>{sniped}%</Text> of the time, vs{' '}
            <Text style={{ color: colors.good, fontWeight: '700' }}>{clean}%</Text> with no sniping.
          </Text>
          <Text style={[appStyles.muted, { fontSize: 11 }]}>
            Correlation, not cause · our recorder + daily pool volume from CoinGecko
          </Text>
        </Card>
      ) : null}
    </View>
  )
}

function Row({ t }: { t: MigrationRow }) {
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: t.mint } })}
      accessibilityRole="button"
    >
      <Card style={{ marginBottom: 8 }}>
        <View style={appStyles.between}>
          <Text style={appStyles.h2} numberOfLines={1}>
            {t.symbol || `${t.mint.slice(0, 4)}…${t.mint.slice(-4)}`}
          </Text>
          <Text style={appStyles.muted}>{ago(t.migrated_at)}</Text>
        </View>
        <View style={appStyles.row}>
          <Badge tone={bucketTone(t.block0_bucket)} label={bucketLabel(t.block0_bucket)} />
          {t.sol_curve === false ? <Badge tone="muted" label="non-SOL curve" /> : null}
        </View>
      </Card>
    </Pressable>
  )
}

export default function MigratedScreen() {
  const q = useQuery({ queryKey: ['migrations'], queryFn: () => api.migrations(6), refetchInterval: 60_000 })
  if (q.isLoading) return <Loading />
  if (q.error && !q.data)
    return (
      <View style={appStyles.scroll}>
        <ErrorBox error={q.error} onRetry={() => q.refetch()} />
      </View>
    )
  return (
    <FlatList
      contentContainerStyle={appStyles.scroll}
      data={q.data?.tokens ?? []}
      keyExtractor={(t) => t.mint}
      ListHeaderComponent={<Header ctx={q.data?.context ?? null} />}
      ListEmptyComponent={<Text style={appStyles.muted}>No migrations in the last 6 hours.</Text>}
      renderItem={({ item }) => <Row t={item} />}
      refreshControl={
        <RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.accent} />
      }
    />
  )
}
