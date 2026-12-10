import { LinearGradient } from 'expo-linear-gradient'
import { PropsWithChildren, useEffect, useState } from 'react'
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native'
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated'
import { appStyles, colors, gradients, toneColor, toneGradient } from '@/constants/app-styles'
import type { Tone } from '@/lib/format'
import { formatError } from '@/utils/format-error'

/** Full-screen background: deep purple glow at the top fading into near-black. */
export function ScreenBg({ children }: PropsWithChildren) {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <LinearGradient colors={gradients.screen} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
      {children}
    </View>
  )
}

/** Card with an optional colored edge on the left (tone) and a fade-in-up entrance. */
export function Card({
  children,
  style,
  tone,
  index = 0,
}: PropsWithChildren<{ style?: StyleProp<ViewStyle>; tone?: Tone; index?: number }>) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 10) * 50).duration(350)} style={[appStyles.card, style]}>
      {tone && tone !== 'muted' ? (
        <LinearGradient
          colors={toneGradient[tone]}
          style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4 }}
        />
      ) : null}
      {children}
    </Animated.View>
  )
}

/** Glowing hero card with a purple → cyan gradient. */
export function HeroCard({ children }: PropsWithChildren) {
  return (
    <Animated.View entering={FadeInDown.duration(450)} style={{ borderRadius: 20, overflow: 'hidden' }}>
      <LinearGradient
        colors={gradients.hero}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ padding: 1.5, borderRadius: 20 }}
      >
        <View style={{ backgroundColor: 'rgba(7,10,18,0.82)', borderRadius: 19, padding: 16, gap: 8 }}>{children}</View>
      </LinearGradient>
    </Animated.View>
  )
}

/** Filled pill. `pulse` makes it breathe (used for heavily sniped tokens). */
export function Badge({ tone, label, pulse }: { tone: Tone; label: string; pulse?: boolean }) {
  const c = toneColor[tone]
  const o = useSharedValue(1)
  useEffect(() => {
    if (pulse) {
      o.value = withRepeat(withSequence(withTiming(0.45, { duration: 700 }), withTiming(1, { duration: 700 })), -1)
    }
  }, [pulse, o])
  const anim = useAnimatedStyle(() => ({ opacity: o.value }))
  return (
    <Animated.View
      style={[
        {
          backgroundColor: `${c}26`,
          borderColor: `${c}99`,
          borderWidth: 1,
          borderRadius: 999,
          paddingHorizontal: 10,
          paddingVertical: 3,
          alignSelf: 'flex-start',
        },
        pulse ? anim : null,
      ]}
    >
      <Text style={{ color: c, fontSize: 12, fontWeight: '800' }}>{label}</Text>
    </Animated.View>
  )
}

/** Animates a number from 0 to `value` once (count-up), then follows changes. */
export function useCountUp(value: number | null | undefined, ms = 900) {
  const [shown, setShown] = useState<number>(0)
  const animatable = value != null && Number.isFinite(value)
  useEffect(() => {
    if (!animatable) return
    const start = Date.now()
    let raf = 0
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / ms)
      const eased = 1 - Math.pow(1 - t, 3)
      setShown(value * eased)
      if (t < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, ms, animatable])
  return animatable ? shown : null
}

export function CountUp({
  value,
  format,
  style,
}: {
  value: number | null | undefined
  format: (n: number | null) => string
  style?: StyleProp<TextStyle>
}) {
  const shown = useCountUp(value)
  return <Text style={style}>{format(shown)}</Text>
}

export function Stat({
  label,
  value,
  tone,
  number,
  format,
}: {
  label: string
  value?: string
  tone?: Tone
  /** when given, the value counts up from 0 */
  number?: number | null
  format?: (n: number | null) => string
}) {
  const style = [appStyles.big, { fontSize: 18 }, tone ? { color: toneColor[tone] } : null]
  return (
    <View
      style={{
        flexBasis: '47%',
        flexGrow: 1,
        gap: 2,
        backgroundColor: 'rgba(255,255,255,0.035)',
        borderRadius: 12,
        padding: 10,
      }}
    >
      <Text style={appStyles.muted}>{label}</Text>
      {format ? <CountUp value={number} format={format} style={style} /> : <Text style={style}>{value}</Text>}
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
  const inner = busy ? (
    <ActivityIndicator color={ghost ? colors.text : colors.accentText} />
  ) : (
    <Text style={ghost ? appStyles.buttonGhostText : appStyles.buttonText}>{title}</Text>
  )
  return (
    <View style={{ gap: 4 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={disabled || busy}
        onPress={() => void press()}
        style={({ pressed }) => [
          { borderRadius: 14, overflow: 'hidden' },
          (disabled || busy) && { opacity: 0.5 },
          pressed && { transform: [{ scale: 0.97 }] },
        ]}
        testID={testID}
      >
        {ghost ? (
          <View style={appStyles.buttonGhost}>{inner}</View>
        ) : (
          <LinearGradient
            colors={gradients.primary}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={appStyles.button}
          >
            {inner}
          </LinearGradient>
        )}
      </Pressable>
      {error ? <Text style={[appStyles.muted, appStyles.textDanger]}>{error}</Text> : null}
    </View>
  )
}

export function Attribution() {
  return (
    <Text style={[appStyles.muted, { fontSize: 11 }]}>
      <Text style={{ color: colors.accent }}>●</Text> Market data provided by CoinGecko · coingecko.com/en/api
    </Text>
  )
}

export function ErrorBox({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  return (
    <Card tone="bad">
      <Text style={[appStyles.text, appStyles.textDanger]}>Could not load: {formatError(error)}</Text>
      {onRetry ? <Button ghost title="Try again" onPress={onRetry} /> : null}
    </Card>
  )
}

export function Loading() {
  return <ActivityIndicator style={{ marginTop: 32 }} color={colors.accent} size="large" />
}

function Bar({ ratio, height, index, active }: { ratio: number; height: number; index: number; active: boolean }) {
  const h = useSharedValue(0)
  useEffect(() => {
    h.value = withDelay(
      index * 12,
      withTiming(Math.max(2, ratio * height), { duration: 650, easing: Easing.out(Easing.cubic) }),
    )
  }, [ratio, height, index, h])
  const anim = useAnimatedStyle(() => ({ height: h.value }))
  return (
    <Animated.View style={[{ flex: 1, borderTopLeftRadius: 3, borderTopRightRadius: 3, overflow: 'hidden' }, anim]}>
      {active ? (
        <LinearGradient colors={gradients.bars} style={{ flex: 1 }} />
      ) : (
        <View style={{ flex: 1, backgroundColor: colors.cardBorder }} />
      )}
    </Animated.View>
  )
}

/** Volume bars from OHLCV candles (volume is index 5); bars grow in from the bottom, cyan → green. */
export function VolumeBars({ candles, height = 90 }: { candles: (number | null)[][]; height?: number }) {
  const vols = candles.map((c) => c[5] ?? 0)
  const max = Math.max(1, ...vols)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', height, gap: 2 }} accessibilityLabel="Volume chart">
      {vols.map((v, i) => (
        <Bar key={`${candles.length}-${i}`} ratio={v / max} height={height} index={i} active={v > 0} />
      ))}
    </View>
  )
}

/** Big gradient wordmark used on top of the main screen. */
export function Wordmark() {
  const glow = useSharedValue(0.6)
  useEffect(() => {
    glow.value = withRepeat(withSequence(withTiming(1, { duration: 1400 }), withTiming(0.6, { duration: 1400 })), -1)
  }, [glow])
  const dot = useAnimatedStyle(() => ({ opacity: glow.value, transform: [{ scale: 0.8 + glow.value * 0.3 }] }))
  return (
    <Animated.View entering={FadeInDown.duration(400)} style={[appStyles.row, { marginBottom: 2 }]}>
      <Text style={[appStyles.title, { fontSize: 28 }]}>
        Launch <Text style={{ color: colors.accent }}>Alerts</Text>
      </Text>
      <Animated.View style={[{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.pink }, dot]} />
    </Animated.View>
  )
}
