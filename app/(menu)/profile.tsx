import { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { MySymbolsCard } from '@/components/MySymbolsCard';
import { ProfileDetailsCard } from '@/components/ProfileDetailsCard';
import { Card, Eyebrow, PrimaryButton, Screen, Title } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useAuth } from '@/context/AuthContext';
import { useAppLanguage } from '@/context/AppLanguageContext';
import { APP_LANG_LABEL, APP_LANGS } from '@/lib/field-help';
import { useAppTheme, type ThemeMode, type ThemePreset } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

const modes: { id: ThemeMode; title: string }[] = [
  { id: 'dark', title: 'Dark' },
  { id: 'light', title: 'Light' },
  { id: 'system', title: 'System' },
];

const presets: { id: ThemePreset; title: string; detail: string; swatch: string }[] = [
  { id: 'evergreen', title: 'Evergreen', detail: 'Trading green', swatch: '#78d7ae' },
  { id: 'ocean', title: 'Ocean', detail: 'Cool cyan', swatch: '#70c8d8' },
  { id: 'graphite', title: 'Graphite', detail: 'Warm gold', swatch: '#d3bd85' },
];

export default function ProfileScreen() {
  const styles = useThemedStyles(createStyles);
  const { user, signOut } = useAuth();
  const { preset, mode, appearance, customAccent, setPreset, setMode, setCustomAccent, colors } = useAppTheme();
  const [saving, setSaving] = useState(false);
  const { lang, setLang } = useAppLanguage();
  const [accentDraft, setAccentDraft] = useState(customAccent ?? '');

  useEffect(() => {
    setAccentDraft(customAccent ?? '');
  }, [customAccent]);

  async function chooseTheme(next: ThemePreset) {
    setSaving(true);
    await setPreset(next);
    setSaving(false);
  }

  async function chooseMode(next: ThemeMode) {
    setSaving(true);
    await setMode(next);
    setSaving(false);
  }

  async function saveCustomAccent() {
    setSaving(true);
    const trimmed = accentDraft.trim();
    await setCustomAccent(/^#[0-9A-Fa-f]{6}$/.test(trimmed) ? trimmed : null);
    setSaving(false);
  }

  return (
    <Screen scroll>
      <View>
        <Eyebrow>YOUR ACCOUNT</Eyebrow>
        <Title>Profile</Title>
      </View>

      {user ? <ProfileDetailsCard /> : (
        <Card>
          <Text style={[styles.email, { color: colors.text }]}>User not signed in</Text>
        </Card>
      )}
      {user ? <MySymbolsCard /> : null}
      {user?.id ? (
        <Card>
          <Text style={[styles.role, { color: colors.muted }]}>{user.role.replace('_', ' ')}</Text>
          <Text style={[styles.id, { color: colors.quiet }]}>Account ID · {user.id}</Text>
        </Card>
      ) : null}

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Language · भाषा</Text>
        <Text style={[styles.help, { color: colors.muted }]}>
          Help text of the ⓘ icons (SL and profit protection). Same on web and mobile.
        </Text>
        <View style={styles.modeRow}>
          {APP_LANGS.map((code) => (
            <PrimaryButton
              key={code}
              label={APP_LANG_LABEL[code]}
              variant={lang === code ? 'mint' : 'ghost'}
              fill
              onPress={() => setLang(code)}
            />
          ))}
        </View>
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Appearance</Text>
        <Text style={[styles.help, { color: colors.muted }]}>
          Dark, light, or follow system. Active look: {appearance}.
        </Text>
        <View style={styles.modeRow}>
          {modes.map((item) => {
            const active = mode === item.id;
            return (
              <PrimaryButton
                key={item.id}
                label={item.title}
                variant={active ? 'mint' : 'ghost'}
                fill
                onPress={() => void chooseMode(item.id)}
                disabled={saving}
              />
            );
          })}
        </View>
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Color theme</Text>
        <Text style={[styles.help, { color: colors.muted }]}>Pick a workspace palette.</Text>
        <View style={styles.presets}>
          {presets.map((item) => {
            const active = preset === item.id;
            return (
              <View
                key={item.id}
                style={[
                  styles.presetRow,
                  { borderColor: active ? colors.accent : colors.line, backgroundColor: active ? colors.accentDim : colors.bg },
                ]}
              >
                <View style={[styles.swatch, { backgroundColor: item.swatch }]} />
                <View style={styles.presetText}>
                  <Text style={[styles.presetTitle, { color: colors.text }]}>{item.title}</Text>
                  <Text style={[styles.help, { color: colors.muted }]}>{item.detail}</Text>
                </View>
                <PrimaryButton label={active ? 'Selected' : 'Select'} variant={active ? 'mint' : 'ghost'} onPress={() => void chooseTheme(item.id)} disabled={saving} />
              </View>
            );
          })}
        </View>
      </Card>

      <Card>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>Custom accent</Text>
        <Text style={[styles.help, { color: colors.muted }]}>Optional hex accent (e.g. #78d7ae). Clears when invalid.</Text>
        <TextInput
          value={accentDraft}
          onChangeText={setAccentDraft}
          placeholder="#78d7ae"
          placeholderTextColor={colors.quiet}
          autoCapitalize="none"
          autoCorrect={false}
          style={[styles.input, { borderColor: colors.line, color: colors.text, backgroundColor: colors.bg }]}
        />
        <PrimaryButton label="Apply accent" variant="mint" onPress={() => void saveCustomAccent()} disabled={saving} />
      </Card>

      <PrimaryButton label="Sign out" variant="danger" onPress={() => void signOut()} />
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    avatar: { width: 52, height: 52, borderRadius: 26, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    avatarText: { fontSize: 21, fontWeight: '800' },
    email: { fontSize: 16, fontWeight: '700' },
    role: { fontSize: 12, textTransform: 'capitalize' },
    id: { fontSize: 10 },
    sectionTitle: { fontSize: 15, fontWeight: '700' },
    help: { fontSize: 11, lineHeight: 16 },
    modeRow: { flexDirection: 'row', gap: 8, marginTop: 6 },
    presets: { gap: 8, marginTop: 4 },
    presetRow: { minHeight: 62, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 8, borderWidth: 1, borderRadius: 8 },
    swatch: { width: 14, height: 14, borderRadius: 7 },
    presetText: { flex: 1, gap: 2 },
    presetTitle: { fontSize: 12, fontWeight: '700' },
    input: {
      borderWidth: 1,
      borderRadius: 8,
      paddingHorizontal: 12,
      paddingVertical: 10,
      fontSize: 14,
      marginTop: 6,
      marginBottom: 8,
    },
  });
}