import { Fragment, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch } from '@/lib/api';
import { moneyText, netText, periodText, YEAR_SORTS, yearTotal, type YearResult, type YearSort } from '@/lib/year-results';

/** All results. Null while loading or when they could not be read. */
export function useYearResults(): YearResult[] | null {
  const { token } = useAuth();
  const [rows, setRows] = useState<YearResult[] | null>(null);
  useEffect(() => {
    if (!token) return undefined;
    let gone = false;
    apiFetch<{ rows?: YearResult[] }>('/strategy-performance/year', { token, skipLoader: true })
      .then((body) => { if (!gone) setRows(body.rows ?? []); }).catch(() => undefined);
    return () => { gone = true; };
  }, [token]);
  return rows;
}

/** Win rate and P&L of one strategy over the last year, on its card in the strategy list. INR is India, USD is forex: some strategies are in both. Nothing until the results are read. */
export function YearResultBox({ results, strategyId, currency }: { results: YearResult[] | null; strategyId: string; currency: YearResult['currency'] }) {
  const styles = useThemedStyles(createStyles);
  if (!results) return null;
  const rows = results.filter((row) => row.strategyId === strategyId && row.currency === currency);
  const tone = (value: number) => (value > 0 ? styles.good : value < 0 ? styles.bad : null);
  const [first] = rows;
  const total = rows.length > 1 ? yearTotal(rows) : null;
  if (!first) return <View style={styles.box}><Text style={styles.note}>No 1-year backtest for this strategy yet.</Text></View>;
  return (
    <View style={styles.box}>
      <View style={styles.line}>
        <Text style={[styles.head, styles.name]}>{periodText(first)} · {first.timeframe}</Text>
        <Text style={[styles.head, styles.rate]}>Win</Text>
        <Text style={[styles.head, styles.net]}>P&L</Text>
        <Text style={[styles.head, styles.rate]}>Trades</Text>
      </View>
      {rows.map((row) => (
        <Fragment key={`${row.market}-${row.timeframe}`}>
        <View style={styles.line}>
          <Text style={[styles.value, styles.name]}>{row.market}</Text>
          <Text style={[styles.value, styles.rate]}>{row.trades ? `${Math.round(row.winRate)}%` : '—'}</Text>
          <View style={styles.net}>
            <Text style={[styles.value, styles.right, tone(row.net)]}>{row.trades ? netText(row) : '—'}</Text>
            {row.trades && moneyText(row) ? <Text style={[styles.money, styles.right, tone(row.money ?? 0)]}>{moneyText(row)}</Text> : null}
          </View>
          <Text style={[styles.value, styles.rate]}>{row.trades}</Text>
        </View>
        {row.trades && row.realistic ? (
          <View style={styles.line} accessible>
            <Text style={[styles.head, styles.name]}>Realistic</Text>
            <Text style={[styles.value, styles.rate]}>{Math.round(row.realistic.winRate)}%</Text>
            <View style={styles.net}>
              <Text style={[styles.value, styles.right, tone(row.realistic.net)]}>{netText({ ...row, net: row.realistic.net })}</Text>
              {row.realistic.money === undefined ? null : <Text style={[styles.money, styles.right, tone(row.realistic.money)]}>{moneyText({ money: row.realistic.money, currency })}</Text>}
            </View>
            <Text style={[styles.value, styles.rate]}>{row.realistic.trades}</Text>
          </View>
        ) : null}
        </Fragment>
      ))}
      {total ? (
        <View style={[styles.line, styles.all]}>
          <Text style={[styles.value, styles.name]}>All</Text>
          <Text style={[styles.value, styles.rate]}>{Math.round(total.winRate)}%</Text>
          <Text style={[styles.value, styles.net, tone(total.money ?? 0)]}>{moneyText({ ...total, currency }) || '—'}</Text>
          <Text style={[styles.value, styles.rate]}>{total.trades}</Text>
        </View>
      ) : null}
    </View>
  );
}

/** The order of the strategy cards. */
export function YearSortChips({ value, onChange }: { value: YearSort; onChange: (value: YearSort) => void }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.sorts}>
      {YEAR_SORTS.map((sort) => (
        <Pressable
          key={sort.value} accessibilityRole="button" accessibilityState={{ selected: value === sort.value }}
          style={[styles.sort, value === sort.value && styles.sortOn]} onPress={() => onChange(sort.value)}
        >
          <Text style={[styles.sortText, value === sort.value && styles.good]}>{sort.label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    box: { marginVertical: 6, padding: 10, gap: 6, borderWidth: 1, borderColor: colors.line, borderRadius: 8 },
    line: { flexDirection: 'row', gap: 6 },
    all: { paddingTop: 6, borderTopWidth: 1, borderTopColor: colors.line },
    sorts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    sort: { paddingHorizontal: 12, paddingVertical: 10, borderWidth: 1, borderColor: colors.line, borderRadius: 8 },
    sortOn: { borderColor: colors.mint },
    sortText: { color: colors.muted, fontSize: 12, fontWeight: '600' },
    name: { flex: 1.3 },
    rate: { flex: 0.8, textAlign: 'right' },
    net: { flex: 1.3, textAlign: 'right' },
    right: { textAlign: 'right' },
    head: { color: colors.muted, fontSize: 10, fontWeight: '600' },
    value: { color: colors.text, fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
    money: { color: colors.text, fontSize: 10, fontVariant: ['tabular-nums'] },
    note: { color: colors.muted, fontSize: 10, lineHeight: 15 },
    good: { color: colors.mint },
    bad: { color: colors.red },
  });
}
