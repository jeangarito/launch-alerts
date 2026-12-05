import { Tabs } from 'expo-router'
import { Text } from 'react-native'
import { colors } from '@/constants/app-styles'

function Icon({ glyph, color }: { glyph: string; color: unknown }) {
  return <Text style={{ color: String(color), fontSize: 18 }}>{glyph}</Text>
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerTintColor: colors.text,
        tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.cardBorder },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Just migrated',
          tabBarLabel: 'Migrated',
          tabBarIcon: ({ color }) => <Icon glyph="↗" color={color} />,
        }}
      />
      <Tabs.Screen
        name="watching"
        options={{ title: 'Watching', tabBarIcon: ({ color }) => <Icon glyph="◉" color={color} /> }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Wallet & alerts',
          tabBarLabel: 'Wallet',
          tabBarIcon: ({ color }) => <Icon glyph="⚙" color={color} />,
        }}
      />
    </Tabs>
  )
}
