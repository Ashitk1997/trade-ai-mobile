import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';

import { useAuth } from '@/context/AuthContext';
import { apiFetch, ApiError } from '@/lib/api';
import type { ManualPaymentQuote, ManualPaymentRow } from '@/lib/billing';
import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { gstBuyerBody, type GstBuyer } from '@/lib/gst';
import { useThemedStyles } from '@/hooks/useThemedStyles';


export function ManualPaymentModal({
  visible,
  planId,
  planName,
  onClose,
  onSubmitted,
  gstBuyer,
}: {
  gstBuyer?: GstBuyer | null;
  visible: boolean;
  planId: string;
  planName: string;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const { token } = useAuth();
  const [quote, setQuote] = useState<ManualPaymentQuote | null>(null);
  const [pending, setPending] = useState<ManualPaymentRow[]>([]);
  const [payerName, setPayerName] = useState('');
  const [utr, setUtr] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!token || !visible) return;
    setError('');
    try {
      const [q, mine] = await Promise.all([
        apiFetch<ManualPaymentQuote>(`/billing/manual-payment/quote?${quoteQuery(planId, gstBuyer)}`, { token }),
        apiFetch<ManualPaymentRow[]>('/billing/manual-payment/mine', { token, skipLoader: true }),
      ]);
      setQuote(q);
      setPending(Array.isArray(mine) ? mine : []);
    } catch (e) {
      setQuote(null);
      setError(e instanceof ApiError ? e.message : 'Could not load UPI QR.');
    }
  }, [planId, token, visible, gstBuyer]);

  useEffect(() => {
    if (visible) void load();
    else {
      setQuote(null);
      setError('');
      setPayerName('');
      setUtr('');
      setScreenshotDataUrl('');
      setPreview('');
    }
  }, [visible, load]);

  const hasPending = pending.some((p) => p.status === 'pending');

  async function pickScreenshot() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setError('Allow photo access to upload payment proof.');
      return;
    }
    const pick = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.65,
      base64: true,
    });
    if (pick.canceled || !pick.assets[0]) return;
    const asset = pick.assets[0];
    const mime = asset.mimeType ?? 'image/jpeg';
    if (!asset.base64) {
      setError('Could not read image — try another screenshot.');
      return;
    }
    const dataUrl = `data:${mime};base64,${asset.base64}`;
    if (dataUrl.length > 1_800_000) {
      setError('Image too large — use a smaller screenshot.');
      return;
    }
    setScreenshotDataUrl(dataUrl);
    setPreview(dataUrl);
    setError('');
  }

  async function submit() {
    if (!token) return;
    setBusy(true);
    setError('');
    try {
      await apiFetch('/billing/manual-payment/submit', {
        method: 'POST',
        token,
        body: JSON.stringify({
          planId,
          payerName: payerName.trim(),
          utr: utr.trim(),
          screenshotDataUrl,
          ...gstBuyerBody(gstBuyer),
        }),
      });
      onSubmitted();
      onClose();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Submit failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <View style={styles.shell}>
        <View style={styles.head}>
          <Text style={styles.title}>{planName} · UPI</Text>
          <Pressable onPress={onClose} accessibilityLabel="Close">
            <Text style={styles.close}>Close</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {hasPending ? (
            <Text style={styles.note}>
              Payment under review (UTR: {pending.find((p) => p.status === 'pending')?.utr}).
            </Text>
          ) : null}

          {!quote && !error ? <ActivityIndicator color={colors.mint} style={{ marginVertical: 24 }} /> : null}

          {quote ? (
            <>
              {quote.steps.map((step, i) => (
                <Text key={step} style={styles.step}>
                  {i + 1}. {step}
                </Text>
              ))}
              <Image source={{ uri: quote.qrDataUrl }} style={styles.qr} accessibilityLabel="UPI QR code" />
              <Text style={styles.amount}>
                ₹{quote.amountInr.toLocaleString('en-IN')}
                {quote.tax
                  ? ` (₹${quote.tax.taxableInr.toLocaleString('en-IN')} + ${quote.tax.ratePercent}% GST ₹${quote.tax.totalTaxInr.toLocaleString('en-IN')})`
                  : ''}
              </Text>
              <Text style={styles.meta}>
                {quote.payeeName} · {quote.upiIdMasked}
              </Text>

              <Text style={styles.label}>Payer name</Text>
              <TextInput style={styles.input} value={payerName} onChangeText={setPayerName} placeholder="Name in UPI app" placeholderTextColor={colors.quiet} />

              <Text style={styles.label}>UTR / reference</Text>
              <TextInput style={styles.input} value={utr} onChangeText={setUtr} placeholder="12-digit UTR" autoCapitalize="characters" placeholderTextColor={colors.quiet} />

              <PrimaryButton label={preview ? 'Change screenshot' : 'Attach payment screenshot'} onPress={() => void pickScreenshot()} variant="ghost" />
              {preview ? <Image source={{ uri: preview }} style={styles.preview} /> : null}

              <PrimaryButton
                label="Submit for owner review"
                onPress={() => void submit()}
                loading={busy}
                disabled={busy || hasPending || !payerName.trim() || !utr.trim() || !screenshotDataUrl}
              />
            </>
          ) : null}

          {error ? <Text style={styles.error}>{error}</Text> : null}
        </ScrollView>
      </View>
    </Modal>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  shell: { flex: 1, backgroundColor: theme.bg },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: theme.line,
  },
  title: { color: theme.text, fontSize: 17, fontWeight: '700' },
  close: { color: theme.mint, fontSize: 15, fontWeight: '600' },
  body: { padding: 16, gap: 10, paddingBottom: 40 },
  step: { color: theme.muted, fontSize: 12, lineHeight: 18 },
  qr: { width: 260, height: 260, alignSelf: 'center', borderRadius: 8, marginVertical: 8 },
  amount: { color: theme.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  meta: { color: theme.muted, fontSize: 12, textAlign: 'center', marginBottom: 8 },
  label: { color: theme.muted, fontSize: 11, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: theme.line,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontSize: 14,
    backgroundColor: theme.panel,
  },
  preview: { width: '100%', height: 160, borderRadius: 8, marginTop: 4 },
  note: { color: theme.mint, fontSize: 12 },
  error: { color: theme.red, fontSize: 13, marginTop: 8 },
  });
}

function quoteQuery(planId: string, buyer?: GstBuyer | null): string {
  const params = new URLSearchParams({ planId });
  if (buyer?.stateCode) params.set('state', buyer.stateCode);
  if (buyer?.gstin.trim()) params.set('gstin', buyer.gstin.trim().toUpperCase());
  return params.toString();
}
