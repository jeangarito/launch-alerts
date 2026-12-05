import '@/lib/background' // defines the background task at startup (Android may start the app only to run it)
import * as Notifications from 'expo-notifications'
import { router, Stack } from 'expo-router'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import 'react-native-reanimated'
import { AppProviders } from '@/components/app-providers'
import { colors } from '@/constants/app-styles'

function useOpenTokenFromNotification() {
  useEffect(() => {
    function open(n: Notifications.Notification | undefined) {
      const mint = n?.request.content.data?.mint
      if (typeof mint === 'string') router.push({ pathname: '/token/[mint]', params: { mint } })
    }
    const last = Notifications.getLastNotificationResponse()
    if (last) open(last.notification)
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification))
    return () => sub.remove()
  }, [])
}

export default function RootLayout() {
  useOpenTokenFromNotification()
  return (
    <AppProviders>
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          contentStyle: { backgroundColor: colors.bg },
        }}
      >
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="token/[mint]" options={{ title: 'Token' }} />
      </Stack>
      <StatusBar style="light" />
    </AppProviders>
  )
}
