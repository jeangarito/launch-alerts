import Clipboard from '@react-native-clipboard/clipboard'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { FlatList, Pressable, RefreshControl, Text, TextInput, View } from 'react-native'
import { Attribution, Badge, Button, Card, ErrorBox, ScreenBg } from '@/components/ui'
import { appStyles, colors } from '@/constants/app-styles'
import { useWatchlist } from '@/features/watchlist/watchlist-provider'
import { isMigrated, volumeH1 } from '@/lib/alerts'
import { api, extractMint, TokenRow } from '@/lib/api'
import { bucketLabel, bucketTone, usd } from '@/lib/format'

function AddToken() {
  const { follow } = useWatchlist()
  const [text, setText] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  async function add(raw: string) {
    const mint = extractMint(raw)
    if (!mint) {
      setMsg('That does not look like a Solana token address')
      return
    }
    await follow(mint)
    setText('')
    setMsg(null)
  }
  return (
    <Card tone="good">
      <Text style={[appStyles.h2, { color: colors.accent }]}>Follow a token</Text>
      <TextInput
        style={appStyles.input}
        placeholder="Paste a mint address or pump.fun link"
        placeholderTextColor={colors.muted}
        value={text}
        onChangeText={setText}
        autoCapitalize="none"
        autoCorrect={false}
        onSubmitEditing={() => void add(text)}
      />
      <View style={appStyles.row}>
        <View style={{ flex: 1 }}>
          <Button title="Follow" onPress={() => add(text)} disabled={!text.trim()} />
        </View>
        <View style={{ flex: 1 }}>
          <Button ghost title="Paste" onPress={async () => add(await Clipboard.getString())} />
        </View>
      </View>
      {msg ? <Text style={[appStyles.muted, appStyles.textDanger]}>{msg}</Text> : null}
    </Card>
  )
}

function Row({ row, threshold, index }: { row: TokenRow; threshold: number; index: number }) {
  const vol = volumeH1(row)
  const migrated = isMigrated(row)
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/token/[mint]', params: { mint: row.mint } })}
      accessibilityRole="button"
      style={({ pressed }) => pressed && { transform: [{ scale: 0.98 }] }}
    >
      <Card style={{ marginBottom: 8, paddingLeft: 18 }} tone={bucketTone(row.ours?.block0_bucket)} index={index}>
        <View style={appStyles.between}>
          <Text style={appStyles.h2} numberOfLines={1}>
            {row.ours?.symbol || row.market?.symbol || `${row.mint.slice(0, 4)}…${row.mint.slice(-4)}`}
          </Text>
          <Text style={[appStyles.text, { fontWeight: '800', color: colors.accent2 }]}>
            {usd(row.market?.price_usd)}
          </Text>
        </View>
        <View style={[appStyles.row, { flexWrap: 'wrap' }]}>
          <Badge tone={migrated ? 'good' : 'muted'} label={migrated ? 'On PumpSwap' : 'Bonding curve'} />
          <Badge
            tone={bucketTone(row.ours?.block0_bucket)}
            label={bucketLabel(row.ours?.block0_bucket)}
            pulse={row.ours?.block0_bucket === '15%+'}
          />
        </View>
        <Text style={appStyles.muted}>
          1 h volume {usd(vol)} · alert at {usd(threshold)}
          {row.market_status === 'unavailable'
            ? ' · market data unavailable right now'
            : row.market_status === 'not_listed'
              ? ' · not on CoinGecko yet'
              : ''}
        </Text>
      </Card>
    </Pressable>
  )
}

export default function WatchingScreen() {
  const { watchlist, thresholdOf, ready } = useWatchlist()
  const q = useQuery({
    queryKey: ['tokens', watchlist.mints],
    queryFn: () => api.tokens(watchlist.mints),
    enabled: ready && watchlist.mints.length > 0,
    refetchInterval: 60_000,
  })
  return (
    <ScreenBg>
      <FlatList
        contentContainerStyle={appStyles.scroll}
        data={watchlist.mints.length ? (q.data?.tokens ?? []) : []}
        keyExtractor={(t) => t.mint}
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: 12 }}>
            <AddToken />
            {q.error && !q.data && watchlist.mints.length > 0 ? (
              <ErrorBox error={q.error} onRetry={() => q.refetch()} />
            ) : null}
          </View>
        }
        ListEmptyComponent={
          watchlist.mints.length === 0 ? (
            <Text style={appStyles.muted}>
              Follow tokens to get a notification when they migrate or their volume crosses your alert.
            </Text>
          ) : undefined
        }
        ListFooterComponent={q.data ? <Attribution /> : undefined}
        renderItem={({ item, index }) => <Row row={item} threshold={thresholdOf(item.mint)} index={index} />}
        refreshControl={
          <RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor={colors.accent} />
        }
      />
    </ScreenBg>
  )
}
