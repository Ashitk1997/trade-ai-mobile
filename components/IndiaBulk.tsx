import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { ConfirmActionModal } from '@/components/ConfirmActionModal';
import { IndiaTrailFields, TRAIL_OFF, trailValid, type TrailInput } from '@/components/IndiaTrailFields';
import { PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';

/** One setting of every strategy in the list: how many have it on, and buttons that change all of them at once. */
export function BulkLine({ label, note, on, total, startable = total - on, busy, onText = 'All on', offText = 'All off', confirmOff, onSet }: {
  label: string; note?: string; on: number; total: number;
  /** How many "All on" would change. */
  startable?: number;
  busy: boolean; onText?: string; offText?: string;
  /** Asked before switching everything off. */
  confirmOff?: string; onSet: (on: boolean) => void;
}) {
  const styles = useThemedStyles(createStyles);
  const [asking, setAsking] = useState(false);
  return (
    <View style={styles.box}>
      <Text style={styles.title}>{label} <Text style={styles.muted}>{on} of {total} on</Text></Text>
      {note ? <Text style={styles.muted}>{note}</Text> : null}
      <View style={styles.row}>
        <PrimaryButton label={onText} variant="ghost" fill disabled={busy || startable === 0} onPress={() => onSet(true)} />
        <PrimaryButton label={offText} variant="ghost" fill disabled={busy || on === 0} onPress={() => (confirmOff ? setAsking(true) : onSet(false))} />
      </View>
      <ConfirmActionModal
        visible={asking} title={`${label}: ${offText.toLowerCase()}?`} message={confirmOff ?? ''} confirmLabel={offText}
        onClose={() => setAsking(false)} onConfirm={() => { setAsking(false); onSet(false); }}
      />
    </View>
  );
}

/** The same Trailing SL (R) for every strategy that can have one. */
export function BulkTrail({ on, total, busy, onApply }: { on: number; total: number; busy: boolean; onApply: (trail: TrailInput) => void }) {
  const styles = useThemedStyles(createStyles);
  const [open, setOpen] = useState(false);
  const [trail, setTrail] = useState<TrailInput>({ ...TRAIL_OFF, on: true });
  return (
    <View style={styles.box}>
      <Text style={styles.title}>Trailing SL (R) <Text style={styles.muted}>{on} of {total} on</Text></Text>
      <Text style={styles.muted}>The SL follows the price, nothing is closed early.</Text>
      {open ? (
        <>
          <IndiaTrailFields value={trail} onChange={setTrail} />
          <Text style={styles.muted}>Replaces the trailing SL (R) of all {total} strategies, from their next trade.</Text>
          <View style={styles.row}>
            <PrimaryButton label="Cancel" variant="ghost" fill onPress={() => setOpen(false)} />
            <PrimaryButton label="Apply to all" fill disabled={busy || !trailValid(trail)} onPress={() => { setOpen(false); onApply(trail); }} />
          </View>
        </>
      ) : (
        <View style={styles.row}>
          <PrimaryButton label="Set for all…" variant="ghost" fill disabled={busy} onPress={() => setOpen(true)} />
          <PrimaryButton label="All off" variant="ghost" fill disabled={busy || on === 0} onPress={() => onApply(TRAIL_OFF)} />
        </View>
      )}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    box: { gap: 8, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.line, borderRadius: 12 },
    row: { flexDirection: 'row', gap: 10 },
    title: { color: colors.text, fontSize: 14, fontWeight: '600' },
    muted: { color: colors.muted, fontSize: 12, fontWeight: '400' },
  });
}
