import { StyleSheet } from 'react-native'
import type { Tone } from '@/lib/format'

export const colors = {
  bg: '#070A12',
  bgTop: '#120B2E', // deep purple at the top of every screen, fading into bg
  card: '#111827',
  cardBorder: '#232F45',
  text: '#F1F5FF',
  muted: '#93A1BD',
  accent: '#14F195', // Solana green
  accent2: '#00D1FF', // cyan
  purple: '#9945FF', // Solana purple
  pink: '#FF4D9D',
  accentText: '#03140C',
  good: '#2CF29A',
  warn: '#FFB020',
  bad: '#FF4D6D',
}

/** Gradients used across the app (LinearGradient colors). */
export const gradients = {
  screen: [colors.bgTop, colors.bg, colors.bg] as const,
  primary: [colors.accent, colors.accent2] as const,
  hero: [colors.purple, '#5B2EFF', colors.accent2] as const,
  border: [colors.purple, colors.accent2, colors.accent] as const,
  bars: [colors.accent2, colors.accent] as const,
}

export const toneColor: Record<Tone, string> = {
  good: colors.good,
  warn: colors.warn,
  bad: colors.bad,
  muted: colors.muted,
}

/** Two-stop gradient per tone, for card edges and badges. */
export const toneGradient: Record<Tone, readonly [string, string]> = {
  good: [colors.accent, colors.accent2],
  warn: [colors.warn, '#FF7A00'],
  bad: [colors.bad, colors.pink],
  muted: [colors.cardBorder, colors.cardBorder],
}

export const appStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  scroll: { padding: 16, gap: 12 },
  stack: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 18,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
  },
  title: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: 0.2 },
  h2: { color: colors.text, fontSize: 16, fontWeight: '800' },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  mono: { color: colors.muted, fontSize: 12, fontFamily: 'monospace' },
  big: { color: colors.text, fontSize: 20, fontWeight: '800' },
  button: {
    borderRadius: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  buttonText: { color: colors.accentText, fontWeight: '800', fontSize: 15 },
  buttonGhost: {
    borderColor: colors.cardBorder,
    backgroundColor: 'rgba(255,255,255,0.04)',
    borderWidth: 1,
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  buttonGhostText: { color: colors.text, fontWeight: '700', fontSize: 14 },
  input: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    padding: 11,
    fontSize: 14,
  },
  textDanger: { color: colors.bad },
  textSuccess: { color: colors.good },
})
