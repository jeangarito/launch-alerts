import { Tabs } from 'expo-router'
import { Text } from 'react-native'
import { colors } from '@/constants/app-styles'

function Icon({ glyph, color }: { glyph: string; color: unknown }) {
  return <Text style={{ color: String(color), fontSize: 20, fontWeight: '800' }}>{glyph}</Text>
}

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.bgTop },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: '800' },
        headerShadowVisible: false,
        tabBarStyle: { backgroundColor: '#0B0F1C', borderTopColor: colors.cardBorder, height: 62, paddingTop: 6 },
        tabBarLabelStyle: { fontWeight: '700' },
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
