import * as BackgroundTask from 'expo-background-task'
import * as Notifications from 'expo-notifications'
import * as TaskManager from 'expo-task-manager'
import { Platform } from 'react-native'
import { evaluate } from '@/lib/alerts'
import { api } from '@/lib/api'
import { storage } from '@/lib/storage'

/**
 * Background check: about every 15 minutes (Android decides the exact time; it can be later when the battery is low) the app asks
 * our server for its followed tokens and shows a LOCAL notification when an alert rule fires. No push service, no Firebase:
 * nothing leaves the phone except the list of token addresses sent to our server.
 */
export const TASK = 'launch-alerts-check'
const CHANNEL = 'alerts'

export async function checkNow(): Promise<{ alerts: number }> {
  const w = await storage.getWatchlist()
  if (w.mints.length === 0) {
    await storage.setLastRun({ at: Date.now(), ok: true, alerts: 0 })
    return { alerts: 0 }
  }
  try {
    const res = await api.tokens(w.mints)
    const { notes, snapshots } = evaluate(res.tokens, await storage.getSnapshots(), w.thresholds, Date.now())
    await storage.setSnapshots(snapshots)
    for (const n of notes) {
      await Notifications.scheduleNotificationAsync({
        content: { title: n.title, body: n.body, data: { mint: n.mint, url: `launchalerts://token/${n.mint}` } },
        trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
      })
    }
    await storage.setLastRun({ at: Date.now(), ok: true, alerts: notes.length })
    return { alerts: notes.length }
  } catch (e) {
    await storage.setLastRun({ at: Date.now(), ok: false, alerts: 0 })
    throw e
  }
}

// Must run at module load (imported from the root layout), so Android can start the task without opening the UI.
TaskManager.defineTask(TASK, async () => {
  try {
    await checkNow()
    return BackgroundTask.BackgroundTaskResult.Success
  } catch {
    return BackgroundTask.BackgroundTaskResult.Failed
  }
})

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
})

export async function enableAlerts(): Promise<boolean> {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Token alerts',
      importance: Notifications.AndroidImportance.HIGH,
    })
  }
  const current = await Notifications.getPermissionsAsync()
  const granted = current.granted || (await Notifications.requestPermissionsAsync()).granted
  if (!granted) return false
  if (!(await TaskManager.isTaskRegisteredAsync(TASK))) {
    await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 })
  }
  return true
}

export async function alertsEnabled(): Promise<boolean> {
  const [perm, registered] = await Promise.all([
    Notifications.getPermissionsAsync(),
    TaskManager.isTaskRegisteredAsync(TASK),
  ])
  return perm.granted && registered
}
