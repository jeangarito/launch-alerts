import { PropsWithChildren, useState } from 'react'
import { ActivityIndicator, Pressable, StyleProp, Text, View, ViewStyle } from 'react-native'
import { appStyles, colors, toneColor } from '@/constants/app-styles'
import type { Tone } from '@/lib/format'
import { formatError } from '@/utils/format-error'

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[appStyles.card, style]}>{children}</View>
}

export function Badge({ tone, label }: { tone: Tone; label: string }) {
  const c = toneColor[tone]
  return (
    <View
      style={{
        borderColor: c,
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
        alignSelf: 'flex-start',
      }}
    >
      <Text style={{ color: c, fontSize: 12, fontWeight: '600' }}>{label}</Text>
    </View>
  )
}

export function Stat({ label, value, tone }: { label: string; value: string; tone?: Tone }) {
  return (
    <View style={{ flexBasis: '47%', flexGrow: 1, gap: 2 }}>
      <Text style={appStyles.muted}>{label}</Text>
      <Text style={[appStyles.big, { fontSize: 17 }, tone ? { color: toneColor[tone] } : null]}>{value}</Text>
    </View>
  )
}

export function Button({
  title,
  onPress,
  ghost,
  disabled,
  testID,
}: {
  title: string
  onPress: () => void | Promise<unknown>
  ghost?: boolean
  disabled?: boolean
  testID?: string
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  async function press() {
    if (busy) return
    setBusy(true)
    setError(null)
    try {
      await onPress()
    } catch (e) {
      setError(formatError(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={disabled || busy}
        onPress={() => void press()}
        style={[ghost ? appStyles.buttonGhost : appStyles.button, (disabled || busy) && { opacity: 0.5 }]}
        testID={testID}
      >
        {busy ? (
          <ActivityIndicator color={ghost ? colors.text : colors.accentText} />
        ) : (
          <Text style={ghost ? appStyles.buttonGhostText : appStyles.buttonText}>{title}</Text>
        )}
      </Pressable>
      {error ? <Text style={[appStyles.muted, appStyles.textDanger]}>{error}</Text> : null}
    </View>
  )
}

export function Attribution() {
  return (
    <Text style={[appStyles.muted, { fontSize: 11 }]}>Market data provided by CoinGecko · coingecko.com/en/api</Text>
  )
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Card>
      <Text style={[appStyles.text, appStyles.textDanger]}>Could not load: {formatError(error)}</Text>
      {onRetry ? <Button ghost title="Try again" onPress={onRetry} /> : null}
    </Card>
  )
}

export function Loading() {
  return <ActivityIndicator style={{ marginTop: 32 }} color={colors.accent} />
}

/** Volume bars from OHLCV candles (volume is index 5). Plain Views: no chart library needed. */
export function VolumeBars({ candles, height = 72 }: { candles: (number | null)[][]; height?: number }) {
  const vols = candles.map((c) => c[5] ?? 0)
  const max = Math.max(1, ...vols)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 1 }} accessibilityLabel="Volume chart">
      {vols.map((v, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: Math.max(1, (v / max) * height),
            backgroundColor: v > 0 ? colors.accent : colors.cardBorder,
            borderRadius: 1,
          }}
        />
      ))}
    </View>
  )
}
