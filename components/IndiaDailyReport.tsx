import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { Card, PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useOwnerAccess } from '@/lib/owner-access';
import { alertsFetch, istToday, type AlertsOverview, type DailyReport } from '@/lib/india-strategies';

const DAY_MS = 86_400_000;
const shiftDay = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const label = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', {
  weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
});

/** What the card needs of a report; India and forex reports both have it. */
type ReportPicture = Pick<DailyReport, 'day' | 'rows' | 'cancelled' | 'png' | 'filename'>;

/**
 * The daily P&L picture of the India alerts: sent to the alert groups and the free group after 3:16 PM, and here for any day. Forex
 * passes its own `fetchReport` and `note`.
 */
export function IndiaDailyReport({ data, fetchReport, note }: {
  data: Pick<AlertsOverview, 'channel'>;
  fetchReport?: (day: string, token: string) => Promise<ReportPicture>;
  note?: string;
}) {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const { telegram } = useOwnerAccess();
  const [day, setDay] = useState(istToday());
  const [report, setReport] = useState<ReportPicture | null>(null);
  const [ratio, setRatio] = useState(1.6);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const today = istToday();

  const pick = (next: string) => {
    setDay(next);
    setReport(null);
    setError('');
  };

  async function show() {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      setReport(await (fetchReport ? fetchReport(day, token) : alertsFetch<DailyReport>(`report/${day}`, token)));
    } catch (err) {
      setReport(null);
      setError(err instanceof Error ? err.message : 'Could not make the report.');
    } finally {
      setLoading(false);
    }
  }

  /** Saves the PNG in the app's cache and opens the share sheet (Telegram, WhatsApp, Save image…). */
  async function share() {
    if (!report) return;
    try {
      const file = new File(Paths.cache, report.filename);
      if (file.exists) file.delete();
      file.create();
      file.write(report.png, { encoding: 'base64' });
      if (!(await Sharing.isAvailableAsync())) {
        setError('Sharing is not available on this device.');
        return;
      }
      await Sharing.shareAsync(file.uri, { mimeType: 'image/png', dialogTitle: 'Daily report', UTI: 'public.png' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not share the report.');
    }
  }

  const src = report ? `data:image/png;base64,${report.png}` : '';
  return (
    <Card>
      <Text style={styles.title}>Daily report</Text>
      <Text style={styles.muted}>
        {note ?? (!telegram ? 'P&L picture of the alerts. 1 lot each.' : 'Sent after 3:16 PM, once every trade of the day is closed: to the groups the alerts went to (else the default group) and to the free group. 1 lot each. Send /report in a group for it anytime.')}
        {telegram && data.channel.reportDay === today ? ' Today’s report was sent.' : ''}
      </Text>
      {telegram && data.channel.reportError ? <Text style={styles.error}>{data.channel.reportError}</Text> : null}
      <View style={styles.dayRow}>
        <Pressable accessibilityRole="button" accessibilityLabel="Day before" style={styles.arrow} onPress={() => pick(shiftDay(day, -1))}>
          <Text style={styles.arrowText}>‹</Text>
        </Pressable>
        <Text style={styles.day}>{label(day)}</Text>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Next day" disabled={day >= today}
          style={[styles.arrow, day >= today && styles.off]} onPress={() => pick(shiftDay(day, 1))}
        >
          <Text style={styles.arrowText}>›</Text>
        </Pressable>
      </View>
      <View style={styles.actions}>
        <PrimaryButton fill label="Show" variant="ghost" loading={loading} disabled={loading} onPress={() => void show()} />
        <PrimaryButton fill label="Share / save" disabled={!report || (report.rows === 0 && report.cancelled === 0)} onPress={() => void share()} />
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {report ? (
        report.rows === 0 && report.cancelled === 0
          ? <Text style={styles.muted}>No alert on this day.</Text>
          : (
            <Image
              accessibilityLabel={`Daily report of ${report.day}`} source={{ uri: src }} resizeMode="contain"
              style={[styles.image, { aspectRatio: ratio }]}
              onLoad={(event) => {
                const { width, height } = event.nativeEvent.source;
                if (width && height) setRatio(width / height);
              }}
            />
          )
      ) : null}
    </Card>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    title: { color: colors.text, fontSize: 15, fontWeight: '600' },
    muted: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    error: { color: colors.danger, fontSize: 12 },
    dayRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    arrow: { width: 44, height: 40, borderRadius: 10, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
    arrowText: { color: colors.text, fontSize: 22, fontWeight: '600' },
    off: { opacity: 0.35 },
    day: { flex: 1, textAlign: 'center', color: colors.text, fontSize: 14, fontWeight: '600' },
    actions: { flexDirection: 'row', gap: 10 },
    image: { width: '100%', borderRadius: 10, borderWidth: 1, borderColor: colors.line },
  });
}
