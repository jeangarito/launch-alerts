import { StyleSheet } from 'react-native'
import type { Tone } from '@/lib/format'

export const colors = {
  bg: '#0B0F14',
  card: '#121922',
  cardBorder: '#1E2833',
  text: '#E6EDF3',
  muted: '#8B98A5',
  accent: '#14F195',
  accentText: '#04140C',
  good: '#3DDC97',
  warn: '#F5A524',
  bad: '#FF6B6B',
}

export const toneColor: Record<Tone, string> = {
  good: colors.good,
  warn: colors.warn,
  bad: colors.bad,
  muted: colors.muted,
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
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  h2: { color: colors.text, fontSize: 16, fontWeight: '700' },
  text: { color: colors.text, fontSize: 15, lineHeight: 21 },
  muted: { color: colors.muted, fontSize: 13, lineHeight: 18 },
  mono: { color: colors.muted, fontSize: 12, fontFamily: 'monospace' },
  big: { color: colors.text, fontSize: 20, fontWeight: '700' },
  button: {
    backgroundColor: colors.accent,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  buttonText: { color: colors.accentText, fontWeight: '700', fontSize: 15 },
  buttonGhost: {
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  buttonGhostText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  input: {
    backgroundColor: colors.bg,
    borderColor: colors.cardBorder,
    borderWidth: 1,
    borderRadius: 10,
    color: colors.text,
    padding: 10,
    fontSize: 14,
  },
  textDanger: { color: colors.bad },
  textSuccess: { color: colors.good },
})
