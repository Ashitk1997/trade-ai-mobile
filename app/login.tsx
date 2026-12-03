import { useState } from 'react';
import Constants from 'expo-constants';
import { getAppVersionLabel } from '@/lib/app-version';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { Card, Eyebrow, Hint, PrimaryButton, Screen, Title } from '@/components/ui';
import { authErrorMessage, useAuth } from '@/context/AuthContext';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';

import { getApiBaseUrl } from '@/lib/config';

export default function LoginScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();

  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit() {
    setBusy(true);
    setError('');
    try {
      await signIn(email, password);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen scroll safeAreaTop>
      <Eyebrow>TRADE NEXUS AI</Eyebrow>
      <Title>Sign in</Title>
      <Hint>
        Same account as web. API: {getApiBaseUrl()}
        {Constants.appOwnership !== 'expo' ? ' · baked into this APK at build time' : ''}
        {'\n'}
        App {getAppVersionLabel()}
      </Hint>

      <Card>
        <View style={styles.field}>
          <Text style={styles.label}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            placeholder="you@example.com"
            placeholderTextColor={colors.quiet}
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            placeholder="••••••••"
            placeholderTextColor={colors.quiet}
            style={styles.input}
          />
        </View>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <PrimaryButton label="Continue" onPress={() => void onSubmit()} loading={busy} disabled={!email || !password} />
      </Card>
    </Screen>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
  field: { gap: 6 },
  label: { color: theme.muted, fontSize: 12 },
  input: {
    borderWidth: 1,
    borderColor: theme.line,
    backgroundColor: '#111614',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    color: theme.text,
    fontSize: 15,
  },
  error: { color: theme.red, fontSize: 12 },
  });
}
