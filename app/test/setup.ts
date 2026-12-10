import { vi } from 'vitest'

// expo-linear-gradient is a native view; in tests a plain View stands in for it (same children and style).
vi.mock('expo-linear-gradient', async () => {
  const { createElement } = await import('react')
  const { View } = await import('react-native')
  return {
    LinearGradient: ({ children, style }: { children?: unknown; style?: object }) =>
      createElement(View, { style }, children as never),
  }
})
