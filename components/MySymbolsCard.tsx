import { useState } from 'react';
import { ActivityIndicator, StyleSheet, Switch, Text, View } from 'react-native';

import { Card } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { setMySymbol, useSymbolAccess } from '@/lib/symbols';

/** Profile → My symbols: switch off symbols you do not trade. Only owner-enabled symbols are listed. */
export function MySymbolsCard() {
  const { token } = useAuth();
  const { colors } = useAppTheme();
  const access = useSymbolAccess();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const rows = access.symbols.filter((row) => row.ownerEnabled);

  async function toggle(symbol: string, enabled: boolean) {
    setBusy(symbol);
    setError('');
    try {
      await setMySymbol(token, symbol, enabled);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy('');
    }
  }

  return (
    <Card>
      <Text style={[styles.title, { color: colors.text }]}>My symbols</Text>
      <Text style={[styles.help, { color: colors.muted }]}>
        Switched-off symbols are hidden from symbol pickers, and new trades on them are refused (manual, auto-trade and
        Telegram). Open positions and history always stay visible.
      </Text>
      {!access.loaded ? <ActivityIndicator color={colors.accent} /> : null}
      {access.loaded && rows.length === 0 ? (
        <Text style={[styles.help, { color: colors.muted }]}>No symbols are enabled for your account yet.</Text>
      ) : null}
      {rows.map((row) => (
        <View key={row.symbol} style={[styles.row, { borderColor: row.enabled ? colors.accent : colors.line, backgroundColor: row.enabled ? colors.accentDim : 'transparent' }]}>
          <Text style={[styles.symbol, { color: colors.text }]}>{row.symbol}</Text>
          {busy === row.symbol ? <ActivityIndicator size="small" color={colors.accent} /> : null}
          <Switch
            value={row.enabled}
            disabled={busy !== ''}
            onValueChange={(next) => void toggle(row.symbol, next)}
            trackColor={{ true: colors.accent, false: colors.line }}
          />
        </View>
      ))}
      {error ? <Text style={[styles.help, { color: colors.danger }]}>{error}</Text> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 15, fontWeight: '700' },
  help: { fontSize: 11, lineHeight: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6 },
  symbol: { flex: 1, fontSize: 13, fontWeight: '700', letterSpacing: 0.3 },
});
