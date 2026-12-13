import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';

import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import { Field, Notice } from '@/components/OwnerUi';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { inr, ownerFetch, when, type OwnerPaymentRequest } from '@/lib/owner';

export default function OwnerPaymentsScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const [rows, setRows] = useState<OwnerPaymentRequest[]>([]);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError('');
    try {
      const list = await ownerFetch<OwnerPaymentRequest[]>(token, '/admin/payment-requests?status=pending&limit=50');
      setRows(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the payment queue.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  async function review(row: OwnerPaymentRequest, action: 'approve' | 'reject') {
    setBusyId(row.id);
    setError('');
    setMessage('');
    try {
      const note = action === 'reject' ? notes[row.id]?.trim() || 'Payment could not be verified' : '';
      await ownerFetch(token, `/admin/payment-requests/${encodeURIComponent(row.id)}/${action}`, { method: 'PATCH', body: { note } });
      setMessage(action === 'approve' ? `Approved ${row.userEmail} · ${row.planId}.` : `Rejected ${row.userEmail}.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review failed.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <Screen scroll refreshing={loading} onRefresh={() => void load()}>
      <Hint>Check the UTR and screenshot against your bank or UPI app before approving. Approving assigns the plan or add-on at once.</Hint>
      {error ? <Notice tone="error" text={error} /> : null}
      {message ? <Notice tone="ok" text={message} /> : null}
      {!loading && rows.length === 0 ? <Hint>No pending payment requests.</Hint> : null}
      {rows.map((row) => (
        <Card key={row.id}>
          <Text style={styles.email}>{row.userEmail}</Text>
          <Text style={styles.amount}>
            {row.planId.toUpperCase()}
            {row.kind === 'addon' ? ' (add-on)' : ''} · {inr(row.amountInr)}
          </Text>
          <Text style={styles.meta}>
            Payer: {row.payerName} · UTR: {row.utr}
          </Text>
          {row.createdAt ? <Text style={styles.meta}>Sent {when(row.createdAt)}</Text> : null}
          {row.screenshotDataUrl ? (
            <Image source={{ uri: row.screenshotDataUrl }} style={styles.shot} resizeMode="contain" accessibilityLabel="Payment screenshot" />
          ) : null}
          <Field placeholder="Rejection reason (optional)" value={notes[row.id] ?? ''} onChangeText={(t) => setNotes({ ...notes, [row.id]: t })} maxLength={300} />
          <View style={styles.row}>
            <PrimaryButton
              fill
              label="Approve"
              loading={busyId === row.id}
              disabled={busyId !== ''}
              onPress={() =>
                Alert.alert('Approve payment?', `${row.userEmail} · ${row.planId} · ${inr(row.amountInr)}\nOnly approve after the money is in your account.`, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Approve', onPress: () => void review(row, 'approve') },
                ])
              }
            />
            <PrimaryButton fill variant="danger" label="Reject" disabled={busyId !== ''} onPress={() => void review(row, 'reject')} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    email: { color: theme.text, fontSize: 15, fontWeight: '700' },
    amount: { color: theme.accent, fontSize: 14, fontWeight: '700' },
    meta: { color: theme.muted, fontSize: 12 },
    shot: { width: '100%', height: 320, borderRadius: 8, backgroundColor: theme.bg },
    row: { flexDirection: 'row', gap: 10 },
  });
}
