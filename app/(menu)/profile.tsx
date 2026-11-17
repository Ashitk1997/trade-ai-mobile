import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { Card, Eyebrow, PrimaryButton, Screen, Title } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme, type ThemePreset } from '@/context/AppThemeContext';

const presets: { id: ThemePreset; title: string; detail: string; swatch: string }[] = [
  { id: 'evergreen', title: 'Evergreen', detail: 'Trading green', swatch: '#78d7ae' },
  { id: 'ocean', title: 'Ocean', detail: 'Cool cyan', swatch: '#70c8d8' },
  { id: 'graphite', title: 'Graphite', detail: 'Warm gold', swatch: '#d3bd85' },
];

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const { preset, setPreset, colors } = useAppTheme();
  const [savingTheme, setSavingTheme] = useState(false);

  async function chooseTheme(next: ThemePreset) {
    setSavingTheme(true);
    await setPreset(next);
    setSavingTheme(false);
  }

  return (
    <Screen scroll>
      <View>
        <Eyebrow>YOUR ACCOUNT</Eyebrow>
        <Title>Profile</Title>
      </View>

      <Card>
        <View style={[styles.avatar, { backgroundColor: colors.accentDim, borderColor: colors.line }]}>
          <Text style={[styles.avatarText, { color: colors.accent }]}>{user?.email?.slice(0, 1).toUpperCase() ?? '?'}</Text>
        </View>
        <Text style={[styles.email, { color: colors.text }]}>{user?.email ?? 'User not signed in'}</Text>
        <Text style={[styles.role, { color: colors.muted }]}>{user?.role?.replace('_', ' ') ?? ''}</Text>
        {user?.id ? <Text style={[styles.id, { color: colors.quiet }]}>Account ID · {user.id}</Text> : null}
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
        <Text style={[styles.help, { color: colors.muted }]}>Choose the app accent and dark surface palette.</Text>
        <View style={styles.presets}>
          {presets.map((item) => {
            const active = preset === item.id;
            return (
              <View key={item.id} style={[styles.presetRow, { borderColor: active ? colors.accent : colors.line, backgroundColor: active ? colors.accentDim : colors.bg }]}>
                <View style={[styles.swatch, { backgroundColor: item.swatch }]} />
                <View style={styles.presetText}>
                  <Text style={[styles.presetTitle, { color: colors.text }]}>{item.title}</Text>
                  <Text style={[styles.help, { color: colors.muted }]}>{item.detail}</Text>
                </View>
                <PrimaryButton label={active ? 'Selected' : 'Select'} variant={active ? 'mint' : 'ghost'} onPress={() => void chooseTheme(item.id)} disabled={savingTheme} />
              </View>
            );
          })}
        </View>
      </Card>

      <PrimaryButton label="Sign out" variant="danger" onPress={() => void signOut()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  avatar: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 21, fontWeight: '800' },
  email: { fontSize: 16, fontWeight: '700' },
  role: { fontSize: 12, textTransform: 'capitalize' },
  id: { fontSize: 10 },
  sectionTitle: { fontSize: 15, fontWeight: '700' },
  help: { fontSize: 11, lineHeight: 16 },
  presets: { gap: 8, marginTop: 4 },
  presetRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderWidth: 1, borderRadius: 8 },
  swatch: { width: 14, height: 14, borderRadius: 7 },
  presetText: { flex: 1, gap: 2 },
  presetTitle: { fontSize: 12, fontWeight: '700' },
});