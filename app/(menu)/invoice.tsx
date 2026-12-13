import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Share, StyleSheet, Text, View } from 'react-native';

import { Card, Hint, PrimaryButton, Screen } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { apiFetch, ApiError } from '@/lib/api';
import { formatInr, formatInvoiceDate, invoiceMethodLabel, type BillingInvoice } from '@/lib/billing';
import { gstStateName } from '@/lib/gst';

function invoiceText(inv: BillingInvoice) {
  const period = inv.periodStart || inv.periodEnd ? `${formatInvoiceDate(inv.periodStart)} → ${formatInvoiceDate(inv.periodEnd)}` : '—';
  return [
    `${inv.method === 'complimentary' ? 'Receipt' : inv.tax ? 'Tax invoice' : 'Invoice'} ${inv.invoiceNo}`,
    `${inv.seller.name}`,
    `Date: ${formatInvoiceDate(inv.issuedAt)}`,
    `Billed to: ${inv.customerName} <${inv.customerEmail}>`,
    `Item: ${inv.description}`,
    `Period: ${period}`,
    `Amount: ${formatInr(inv.amountInr)} (${invoiceMethodLabel(inv)}${inv.utr ? `, ${inv.method === 'razorpay' ? 'Payment ID' : 'UTR'} ${inv.utr}` : ''})`,
    inv.tax
      ? `Includes GST ${formatInr(inv.tax.totalTaxInr)} (${inv.tax.intraState ? 'CGST + SGST' : 'IGST'} @ ${inv.tax.ratePercent}%) · Seller GSTIN ${inv.tax.sellerGstin} · Place of supply ${gstStateName(inv.tax.placeOfSupply)}`
      : 'Not registered under GST; no GST is charged.',
  ].join('\n');
}

/** Invoice / payment receipt. PDF download is on the web billing page. */
export default function InvoiceScreen() {
  const styles = useThemedStyles(createStyles);
  const { token } = useAuth();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [invoice, setInvoice] = useState<BillingInvoice | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token || !id) return;
    apiFetch<BillingInvoice>(`/billing/invoices/${encodeURIComponent(id)}`, { token })
      .then(setInvoice)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load invoice.'));
  }, [token, id]);

  if (error) {
    return (
      <Screen scroll>
        <Text style={styles.error}>{error}</Text>
      </Screen>
    );
  }
  if (!invoice) {
    return (
      <Screen scroll>
        <Hint>Loading…</Hint>
      </Screen>
    );
  }

  const free = invoice.method === 'complimentary';
  const s = invoice.seller;
  const tax = invoice.tax ?? null;
  const Row = ({ label, value }: { label: string; value: string }) => (
    <View style={styles.row}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );

  return (
    <Screen scroll>
      <Card>
        <View style={styles.head}>
          <Text style={styles.kind}>{free ? 'RECEIPT' : tax ? 'TAX INVOICE' : 'INVOICE'}</Text>
          <Text style={[styles.badge, free && styles.badgeFree]}>{free ? 'COMPLIMENTARY' : 'PAID'}</Text>
        </View>
        <Text style={styles.seller}>{s.name}</Text>
        {s.address ? <Text style={styles.small}>{s.address}</Text> : null}
        {[s.email, s.phone].filter(Boolean).length ? <Text style={styles.small}>{[s.email, s.phone].filter(Boolean).join(' · ')}</Text> : null}
        {tax ? <Text style={styles.small}>GSTIN: {tax.sellerGstin} · {gstStateName(tax.sellerStateCode)}</Text> : null}
        {s.pan ? <Text style={styles.small}>PAN: {s.pan}</Text> : null}
      </Card>

      <Card>
        <Row label="Invoice no" value={invoice.invoiceNo} />
        <Row label="Date" value={formatInvoiceDate(invoice.issuedAt)} />
        <Row label="Billed to" value={invoice.customerName} />
        <Row label="Email" value={invoice.customerEmail} />
        {tax?.buyerGstin ? <Row label="Your GSTIN" value={tax.buyerGstin} /> : null}
        {tax ? <Row label="Place of supply" value={`${gstStateName(tax.placeOfSupply)} (${tax.placeOfSupply})`} /> : null}
        <Row label="Payment" value={invoiceMethodLabel(invoice)} />
        {invoice.utr ? <Row label={invoice.method === 'razorpay' ? 'Payment ID' : 'UTR'} value={invoice.utr} /> : null}
      </Card>

      <Card>
        <Text style={styles.item}>{invoice.description}</Text>
        {invoice.periodStart || invoice.periodEnd ? (
          <Text style={styles.small}>
            {formatInvoiceDate(invoice.periodStart)} → {formatInvoiceDate(invoice.periodEnd)}
          </Text>
        ) : null}
        {invoice.note ? <Text style={styles.small}>{invoice.note}</Text> : null}
        {tax ? (
          <>
            {tax.sacCode ? <Text style={styles.small}>SAC {tax.sacCode}</Text> : null}
            <Row label="Taxable value" value={formatInr(tax.taxableInr)} />
            {tax.intraState ? (
              <>
                <Row label={`CGST @ ${tax.ratePercent / 2}%`} value={formatInr(tax.cgstInr)} />
                <Row label={`SGST @ ${tax.ratePercent / 2}%`} value={formatInr(tax.sgstInr)} />
              </>
            ) : (
              <Row label={`IGST @ ${tax.ratePercent}%`} value={formatInr(tax.igstInr)} />
            )}
          </>
        ) : null}
        <View style={[styles.row, styles.total]}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>{formatInr(invoice.amountInr)}</Text>
        </View>
        {tax ? null : <Text style={styles.small}>Not registered under GST; no GST is charged.</Text>}
        {s.footer ? <Text style={styles.small}>{s.footer}</Text> : null}
      </Card>

      <PrimaryButton label="Share" variant="ghost" onPress={() => void Share.share({ message: invoiceText(invoice) })} />
      <Hint>For a PDF copy, open Billing on the web and use “View / PDF”.</Hint>
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    error: { color: theme.danger },
    head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
    kind: { color: theme.text, fontSize: 20, fontWeight: '700', letterSpacing: 2 },
    badge: { color: theme.accent, borderColor: theme.accent, borderWidth: 1, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2, fontSize: 10, fontWeight: '700' },
    badgeFree: { color: theme.muted, borderColor: theme.line },
    seller: { color: theme.text, fontSize: 15, fontWeight: '700' },
    small: { color: theme.muted, fontSize: 12, lineHeight: 17, marginTop: 2 },
    row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 4 },
    label: { color: theme.quiet, fontSize: 12 },
    value: { color: theme.text, fontSize: 13, flexShrink: 1, textAlign: 'right' },
    item: { color: theme.text, fontSize: 14, fontWeight: '600' },
    total: { borderTopWidth: 1, borderTopColor: theme.line, marginTop: 10, paddingTop: 10 },
    totalLabel: { color: theme.text, fontSize: 15, fontWeight: '700' },
    totalValue: { color: theme.accent, fontSize: 17, fontWeight: '700' },
  });
}
