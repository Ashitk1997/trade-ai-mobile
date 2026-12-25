import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { ReportFile } from '@/lib/india-auto-trade';

export type ReportFormat = 'pdf' | 'png' | 'csv';

const UTI: Record<string, string> = { 'application/pdf': 'com.adobe.pdf', 'image/png': 'public.png', 'text/csv': 'public.comma-separated-values-text' };

/** Saves a report the API sent as base64 JSON in the app's cache and opens the share sheet (Files, Drive, WhatsApp, Telegram…). */
export async function shareReportFile(file: ReportFile, title = 'Backtest report') {
  const out = new File(Paths.cache, file.filename);
  if (out.exists) out.delete();
  out.create();
  out.write(file.data, { encoding: 'base64' });
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device.');
  await Sharing.shareAsync(out.uri, { mimeType: file.mimeType, dialogTitle: title, UTI: UTI[file.mimeType] });
}

/** PDF (summary and every trade), image of the summary, or CSV of every trade, to save or share. */
export function ReportShare({ load, title, label = 'Download / share report', formats = ['pdf', 'png', 'csv'], disabled = false }: {
  load: (format: ReportFormat) => Promise<ReportFile>; title?: string; label?: string; formats?: ReportFormat[]; disabled?: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const [busy, setBusy] = useState<ReportFormat | null>(null);
  const [error, setError] = useState('');

  async function share(format: ReportFormat) {
    setBusy(format);
    setError('');
    try {
      await shareReportFile(await load(format), title);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Could not make the report.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <View style={styles.box}>
      <Text style={styles.label}>⬇ {label}</Text>
      <View style={styles.row}>
        {formats.map((format) => (
          <PrimaryButton
            key={format} fill variant="ghost" label={format === 'png' ? 'Image' : format.toUpperCase()} loading={busy === format}
            disabled={disabled || busy !== null} onPress={() => void share(format)}
          />
        ))}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const createStyles = (c: ThemeColors) => StyleSheet.create({
  box: { gap: 8, padding: 10, borderRadius: 12, borderWidth: 1, borderColor: c.line, backgroundColor: c.accentDim },
  label: { color: c.text, fontSize: 12, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 8 },
  error: { color: c.danger, fontSize: 12 },
});
