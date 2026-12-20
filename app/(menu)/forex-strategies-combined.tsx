import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, Text } from 'react-native';

import { Card, Eyebrow, Hint, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

export default function CandlestickCombinedScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [summary, setSummary] = useState('');

  useEffect(() => {
    if (!token) return;
    void apiFetch<{ combined?: Record<string, number> }>('/candlestick-strategies/combined/performance', {
      token,
    })
      .then((data) => {
        const c = data.combined;
        if (!c) {
          setSummary('No combined stats yet.');
          return;
        }
        setSummary(
          `Signals ${c.totalSignals ?? 0}\nTrades ${c.totalTrades ?? 0}\nWins ${c.wins ?? 0}\nLosses ${c.losses ?? 0}\nNet ${c.netPnlPoints ?? 0} pts`,
        );
      })
      .catch(() => setSummary('Could not load combined performance.'));
  }, [token]);

  return (
    <>
      <Stack.Screen options={{ title: 'Candlestick performance' }} />
      <Screen scroll>
        <Eyebrow>REPORTING</Eyebrow>
        <Title>All six strategies</Title>
        <Hint>Aggregated live performance counters from the API.</Hint>
        <Card>
          <Text style={styles.mono}>{summary}</Text>
        </Card>
      </Screen>
    </>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    mono: { color: theme.text, fontSize: 13, lineHeight: 22, fontFamily: 'monospace' },
  });
}