import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useWallet } from '@/components/wallet-provider'
import { Attribution, Button, Card, HeroCard, ScreenBg } from '@/components/ui'
import { appStyles, colors } from '@/constants/app-styles'
import { useWalletSync } from '@/features/watchlist/use-wallet-sync'
import { useWatchlist } from '@/features/watchlist/watchlist-provider'
import { alertsEnabled, checkNow, enableAlerts } from '@/lib/background'
import { storage } from '@/lib/storage'
import { ellipsify } from '@/utils/ellipsify'

function WalletCard() {
  const { account, connect, disconnect } = useWallet()
  const { watchlist } = useWatchlist()
  const sync = useWalletSync()
  const [status, setStatus] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  function run(task: () => Promise<string | void>) {
    setError(null)
    task()
      .then((s) => setStatus(s ?? null))
      .catch((e) => {
        const msg = String(e?.message ?? e)
        setError(
          /association|cancel/i.test(msg)
            ? `${msg}. If the wallet opened and came straight back: turn off battery saver, unlock the wallet, then try again.`
            : msg,
        )
      })
  }
  return (
    <HeroCard>
      <Text style={[appStyles.h2, { color: colors.accent2, fontSize: 18 }]}>Wallet</Text>
      <Text style={appStyles.muted}>
        Sign a message with your wallet to save your watchlist and load it on another phone. Signing is free: no
        transaction, no funds needed.
      </Text>
      {account ? (
        <View style={appStyles.stack}>
          <Text style={appStyles.text}>
            <Text style={{ color: colors.accent }}>●</Text> Connected: {ellipsify(account.address, 6)}
          </Text>
          <Button
            title={`Sign & save watchlist (${watchlist.mints.length})`}
            onPress={() => run(sync.save)}
            testID="save-watchlist"
          />
          <Button ghost title="Sign & load watchlist" onPress={() => run(sync.load)} testID="load-watchlist" />
          <Button ghost title="Disconnect" onPress={() => run(async () => void (await disconnect()))} />
        </View>
      ) : (
        <View style={appStyles.stack}>
          <Button
            title="Connect wallet"
            onPress={() => run(async () => `Connected: ${ellipsify((await connect()).address, 6)}`)}
            testID="connect-wallet"
          />
          <Text style={appStyles.muted}>
            Uses Solana Mobile Wallet Adapter: Seeker wallet, Phantom, Solflare or any MWA wallet on this phone.
          </Text>
        </View>
      )}
      {status ? <Text style={[appStyles.muted, appStyles.textSuccess]}>{status}</Text> : null}
      {error ? <Text style={[appStyles.muted, { color: colors.bad }]}>{error}</Text> : null}
    </HeroCard>
  )
}

function AlertsCard() {
  const on = useQuery({ queryKey: ['alerts-enabled'], queryFn: alertsEnabled })
  const last = useQuery({ queryKey: ['last-run'], queryFn: storage.getLastRun })
  const [error, setError] = useState<string | null>(null)
  function run(task: () => Promise<void>) {
    setError(null)
    task().catch((e) => setError(String(e?.message ?? e)))
  }
  return (
    <Card tone="warn" index={1} style={{ paddingLeft: 18 }}>
      <Text style={[appStyles.h2, { color: colors.warn }]}>Alerts</Text>
      <Text style={appStyles.muted}>
        About every 15 minutes the phone checks your followed tokens and notifies you when one migrates or its 1-hour
        volume crosses your alert. Android may delay checks to save battery.
      </Text>
      {on.data ? (
        <Text style={[appStyles.text, appStyles.textSuccess]}>Background alerts are on</Text>
      ) : (
        <Button
          title="Turn on alerts"
          onPress={() =>
            run(async () => {
              if (!(await enableAlerts())) throw new Error('Notifications are blocked: allow them in Android settings')
              await on.refetch()
            })
          }
        />
      )}
      <Button
        ghost
        title="Check now"
        onPress={() =>
          run(async () => {
            try {
              await checkNow()
            } finally {
              await last.refetch()
            }
          })
        }
      />
      {error ? <Text style={[appStyles.muted, { color: colors.bad }]}>{error}</Text> : null}
      {last.data ? (
        <Text style={appStyles.muted}>
          Last check {new Date(last.data.at).toLocaleTimeString()} ·{' '}
          {last.data.ok ? `${last.data.alerts} alert(s)` : 'failed (no connection?)'}
        </Text>
      ) : null}
    </Card>
  )
}

export default function SettingsScreen() {
  return (
    <ScreenBg>
      <ScrollView contentContainerStyle={appStyles.scroll}>
        <WalletCard />
        <AlertsCard />
        <Card index={2}>
          <Text style={appStyles.h2}>About the data</Text>
          <Text style={appStyles.muted}>
            Launches, block-0 buying and migrations: Jotaxiom&apos;s recorder of the pump.fun program on Solana mainnet.
            Pools, prices, volume and liquidity: CoinGecko onchain API, fetched by our server (no API key in this app).
            Facts, not financial advice.
          </Text>
          <Attribution />
        </Card>
      </ScrollView>
    </ScreenBg>
  )
}
