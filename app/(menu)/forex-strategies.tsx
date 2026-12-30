import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import {
  createStyles, ForexAddAlert, ForexAlertRow, ForexMessages, ForexRecent, ForexReport, ForexStrategyCard, ForexTelegramCard, ForexUpsell,
  SAMPLE_DONE, useForexAlerts,
} from '@/components/ForexAlerts';
import { Badge, EmptyBox, SectionTitle } from '@/components/IndiaUi';
import { TelegramOnly } from '@/components/TelegramOnly';
import { PrimaryButton, Screen } from '@/components/ui';
import { useYearResults, YearSortChips } from '@/components/YearResult';
import { useAppTheme } from '@/context/AppThemeContext';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { sortByYear, YEAR_NOTES, type YearSort } from '@/lib/year-results';

type Tab = 'alerts' | 'strategies' | 'recent';
type Filter = 'all' | 'engine' | 'candlestick';

/**
 * Forex Strategies: every forex and gold strategy of the backtest list, with Telegram alerts for each (paid group:
 * signal and replies; free group: entry and the moves after it). It replaced the candlestick list.
 */
export default function ForexStrategiesScreen() {
  const styles = useThemedStyles(createStyles);
  const local = useThemedStyles(createLocalStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const { data, load, loadError, actionError, notice, busy, groups, act, addMany } = useForexAlerts(token);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<Tab>('alerts');
  const [picked, setPicked] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const yearResults = useYearResults();
  const [sort, setSort] = useState<YearSort>('default');

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  const on = data?.settings.filter((row) => row.enabled).length ?? 0;
  const live = data?.signals.filter((s) => s.status === 'WAITING' || s.status === 'OPEN').length ?? 0;
  const chatSet = Boolean(data?.channel.telegramChatId);
  const freePrices = data?.feedSource === 'FREE';
  const text = query.trim().toLowerCase();
  const shown = (data?.options.strategies ?? []).filter((s) => (filter === 'all' || s.kind === filter)
    && (!text || s.name.toLowerCase().includes(text) || s.summary.toLowerCase().includes(text) || s.code.toLowerCase().includes(text)));

  return (
    <Screen scroll refreshing={refreshing} onRefresh={() => void refresh()}>
      <ForexMessages loadError={loadError} actionError={actionError} notice={notice} hasData={Boolean(data)} />
      {!data && !loadError ? <ActivityIndicator style={styles.spinner} /> : null}

      {data ? (
        <>
          <ForexUpsell data={data} />
          <View style={styles.bar}>
            <Text style={styles.barTitle}>Forex Strategies</Text>
            <View style={styles.pills}>
              <Badge label={freePrices ? '● Free prices on' : data.feedConnected ? '● MT5 prices on' : '● Prices off'} tone={data.feedConnected || freePrices ? 'good' : 'bad'} />
              <TelegramOnly><Badge label={chatSet ? 'Telegram set' : 'No Telegram chat'} tone={chatSet ? 'good' : 'bad'} /></TelegramOnly>
            </View>
            <View style={styles.barStats}>
              <BarStat label="Alerts on" value={`${on}`} />
              <BarStat label="Waiting · open" value={`${live}`} />
              <BarStat label="Strategies" value={`${data.options.strategies.length}`} />
            </View>
          </View>

          {freePrices ? (
            <EmptyBox>
              MT5 prices are not available, so alerts use free prices. They can differ a little from your broker, and no MT5 order is placed from them. MT5 is used again as soon as it is back.
            </EmptyBox>
          ) : null}

          <View style={styles.tabs} accessibilityRole="tablist">
            {([
              ['alerts', 'My alerts', data.settings.length],
              ['strategies', 'Strategies', data.options.strategies.length],
              ['recent', 'Recent', data.signals.length],
            ] as [Tab, string, number][]).map(([id, label, count]) => (
              <Pressable
                key={id} accessibilityRole="tab" accessibilityState={{ selected: tab === id }}
                style={[styles.tab, tab === id && styles.tabOn]} onPress={() => setTab(id)}
              >
                <Text style={[styles.tabText, tab === id && styles.tabTextOn]} numberOfLines={1}>{label}{count ? ` ${count}` : ''}</Text>
              </Pressable>
            ))}
          </View>

          {tab === 'alerts' ? (
            <>
              <TelegramOnly><ForexTelegramCard data={data} busy={busy} act={act} groups={groups} /></TelegramOnly>
              <ForexReport data={data} />
              <SectionTitle title="My alerts" count={data.settings.length} />
              {data.settings.length === 0 ? <EmptyBox>No alert yet. Add one below.</EmptyBox> : null}
              {data.settings.map((row) => <ForexAlertRow key={row.id} row={row} data={data} busy={busy} act={act} groups={groups ?? []} />)}
              <SectionTitle title="Add an alert" />
              <ForexAddAlert key={picked} data={data} busy={busy} addMany={addMany} initial={picked} groups={groups ?? []} />
            </>
          ) : null}

          {tab === 'strategies' ? (
            <>
              <View style={styles.chips}>
                {([['all', 'All'], ['engine', 'Engines'], ['candlestick', 'Candlestick']] as [Filter, string][]).map(([id, label]) => (
                  <Pressable
                    key={id} accessibilityRole="button" accessibilityState={{ selected: filter === id }}
                    style={[styles.chip, filter === id && styles.chipOn]} onPress={() => setFilter(id)}
                  >
                    <Text style={[styles.chipText, filter === id && styles.chipTextOn]}>{label}</Text>
                  </Pressable>
                ))}
              </View>
              <TextInput
                style={styles.input} value={query} onChangeText={setQuery} placeholder="Search strategies"
                placeholderTextColor={colors.quiet} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search strategies"
              />
              {yearResults ? <YearSortChips value={sort} onChange={setSort} /> : null}
              {yearResults ? <Text style={styles.quiet}>{YEAR_NOTES.USD}</Text> : null}
              {shown.length === 0 ? <EmptyBox>No strategy matches.</EmptyBox> : null}
              {sortByYear(shown, yearResults, 'USD', sort).map((s) => (
                <ForexStrategyCard
                  key={s.id} strategy={s} count={data.settings.filter((row) => row.strategyId === s.id).length}
                  onAdd={() => { setPicked(s.id); setTab('alerts'); }}
                  sampleBlocked={busy || !chatSet || !data.telegramConfigured}
                  onSample={() => void act('test', 'POST', { strategyId: s.id }, SAMPLE_DONE)} yearResults={yearResults}
                />
              ))}
              <PrimaryButton label="Candlestick performance" variant="ghost" onPress={() => router.push('/(menu)/forex-strategies-combined')} />
            </>
          ) : null}

          {tab === 'recent' ? <ForexRecent signals={data.signals} /> : null}
        </>
      ) : null}
      <View style={local.bottom} />
    </Screen>
  );
}

function BarStat({ label, value }: { label: string; value: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.barStat}>
      <Text style={styles.barLabel}>{label}</Text>
      <Text style={styles.barValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

function createLocalStyles() {
  return StyleSheet.create({ bottom: { height: 8 } });
}
