import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Text, View } from 'react-native';

import {
  createStyles, ForexAddAlert, ForexAlertRow, ForexMessages, ForexUpsell, kindText, SAMPLE_DONE, sideText, useForexAlerts,
} from '@/components/ForexAlerts';
import { Badge, EmptyBox, SectionTitle } from '@/components/IndiaUi';
import { TelegramOnly } from '@/components/TelegramOnly';
import { PrimaryButton, Screen } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { timeframeLabel } from '@/lib/forex-alerts';

/** One forex strategy: its Telegram alerts (with MT5 trade for candlestick patterns) and, for engines, its backtest. */
export default function ForexStrategyScreen() {
  const styles = useThemedStyles(createStyles);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { token } = useAuth();
  const { data, loadError, actionError, notice, busy, groups, act, addMany } = useForexAlerts(token);
  const strategy = data?.options.strategies.find((s) => s.id === id);
  const rows = data?.settings.filter((row) => row.strategyId === id) ?? [];
  const chatSet = Boolean(data?.channel.telegramChatId);

  return (
    <>
      <Stack.Screen options={{ title: strategy?.name ?? 'Forex strategy' }} />
      <Screen scroll>
        <ForexMessages loadError={loadError} actionError={actionError} notice={notice} hasData={Boolean(data)} />
        {!data && !loadError ? <ActivityIndicator style={styles.spinner} /> : null}
        {data && !strategy ? <Text style={styles.loss}>This strategy was not found.</Text> : null}
        {data && strategy ? (
          <>
            <ForexUpsell data={data} />
            <View style={styles.bar}>
              <Text style={styles.barTitle}>{strategy.name}<Text style={styles.code}> #{strategy.code}</Text></Text>
              <View style={styles.pills}>
                <Badge label={kindText(strategy.kind)} tone={strategy.kind === 'candlestick' ? 'good' : 'neutral'} />
                <Badge label={sideText(strategy.side)} tone="neutral" />
              </View>
              {strategy.summary ? <Text style={styles.text}>{strategy.summary}</Text> : null}
              <Text style={styles.quiet}>{strategy.timeframes.map(timeframeLabel).join(' · ')} · {strategy.symbols.join(', ')}</Text>
              <TelegramOnly>
                <PrimaryButton
                  label="Send sample" variant="ghost" disabled={busy || !chatSet || !data.telegramConfigured}
                  onPress={() => void act('test', 'POST', { strategyId: strategy.id }, SAMPLE_DONE)}
                />
              </TelegramOnly>
              {strategy.kind === 'engine' ? (
                <PrimaryButton label="Backtest this strategy" variant="ghost" onPress={() => router.push(`/(menu)/backtest?strategy=${encodeURIComponent(strategy.id)}`)} />
              ) : null}
            </View>
            <SectionTitle title="Alerts of this strategy" count={rows.length} />
            {rows.length === 0 ? <EmptyBox>No alert yet. Pick the symbols below.</EmptyBox> : null}
            {rows.map((row) => <ForexAlertRow key={row.id} row={row} data={data} busy={busy} act={act} groups={groups ?? []} />)}
            <SectionTitle title="Add an alert" />
            <ForexAddAlert data={data} busy={busy} addMany={addMany} groups={groups ?? []} only={strategy} />
          </>
        ) : null}
      </Screen>
    </>
  );
}
