import { useRef, useState, type ComponentRef } from 'react';
import {
  ActivityIndicator,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { authErrorMessage, useAuth } from '@/context/AuthContext';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import { useAppTheme } from '@/context/AppThemeContext';
import { getAppVersionLabel } from '@/lib/app-version';
import { getApiBaseUrl } from '@/lib/config';

const LOGO = require('../assets/images/icon.png');

export default function LoginScreen() {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'email' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const canSubmit = Boolean(email.trim() && password) && !busy;

  async function onSubmit() {
    if (!canSubmit) return;
    setBusy(true);
    setError('');
    try {
      await signIn(email.trim(), password);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {/* Soft background glows */}
      <View pointerEvents="none" style={[styles.glow, styles.glowTop, { backgroundColor: colors.accent }]} />
      <View pointerEvents="none" style={[styles.glow, styles.glowBottom, { backgroundColor: colors.accent }]} />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.brand}>
          <View style={styles.logoRing}>
            <Image source={LOGO} style={styles.logo} resizeMode="contain" />
          </View>
          <Text style={styles.brandName}>Trade Nexus AI</Text>
          <Text style={styles.tagline}>Signals · Auto-trade · MT5</Text>
        </View>

        <View style={styles.card}>
          <Text style={styles.title}>Welcome back</Text>
          <Text style={styles.subtitle}>Sign in with the same account you use on the web.</Text>

          <View style={styles.field}>
            <Text style={styles.label}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
              onSubmitEditing={() => passwordRef.current?.focus()}
              onFocus={() => setFocused('email')}
              onBlur={() => setFocused(null)}
              placeholder="you@example.com"
              placeholderTextColor={colors.quiet}
              style={[styles.input, focused === 'email' && styles.inputFocused]}
            />
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <View style={[styles.input, styles.passwordWrap, focused === 'password' && styles.inputFocused]}>
              <TextInput
                ref={passwordRef}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete="password"
                textContentType="password"
                returnKeyType="go"
                onSubmitEditing={() => void onSubmit()}
                onFocus={() => setFocused('password')}
                onBlur={() => setFocused(null)}
                placeholder="••••••••"
                placeholderTextColor={colors.quiet}
                style={styles.passwordInput}
              />
              <Pressable
                onPress={() => setShowPassword((v) => !v)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
              >
                <Text style={styles.toggle}>{showPassword ? 'Hide' : 'Show'}</Text>
              </Pressable>
            </View>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          <Pressable
            onPress={() => void onSubmit()}
            disabled={!canSubmit}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: colors.accent },
              !canSubmit && styles.buttonDisabled,
              pressed && canSubmit && styles.buttonPressed,
            ]}
          >
            {busy ? <ActivityIndicator color={colors.bg} /> : <Text style={[styles.buttonText, { color: colors.bg }]}>Sign in</Text>}
          </Pressable>
        </View>

        <Text style={styles.footer}>
          App {getAppVersionLabel()}
          {/* Server address only in development builds, never in a release APK. */}
          {__DEV__ ? `\n${getApiBaseUrl()}` : ''}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, overflow: 'hidden' },
    glow: { position: 'absolute', width: 360, height: 360, borderRadius: 180, opacity: 0.09 },
    glowTop: { top: -170, right: -120 },
    glowBottom: { bottom: -200, left: -150 },
    scroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 22 },
    brand: { alignItems: 'center', marginBottom: 26 },
    logoRing: {
      width: 84,
      height: 84,
      borderRadius: 24,
      backgroundColor: theme.panel,
      borderWidth: 1,
      borderColor: theme.accentDim,
      alignItems: 'center',
      justifyContent: 'center',
      marginBottom: 14,
      shadowColor: theme.accent,
      shadowOpacity: 0.35,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 0 },
      elevation: 8,
    },
    logo: { width: 60, height: 60, borderRadius: 14 },
    brandName: { color: theme.text, fontSize: 24, fontWeight: '800', letterSpacing: 0.3 },
    tagline: { color: theme.accent, fontSize: 12, fontWeight: '600', letterSpacing: 1.2, marginTop: 4 },
    card: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: theme.panel,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: theme.line,
      padding: 22,
      gap: 14,
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 10 },
      elevation: 6,
    },
    title: { color: theme.text, fontSize: 20, fontWeight: '700', textAlign: 'center' },
    subtitle: { color: theme.muted, fontSize: 13, textAlign: 'center', marginTop: -8, marginBottom: 4, lineHeight: 18 },
    field: { gap: 6 },
    label: { color: theme.muted, fontSize: 12, fontWeight: '600' },
    input: {
      borderWidth: 1,
      borderColor: theme.line,
      backgroundColor: theme.bg,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 12,
      color: theme.text,
      fontSize: 15,
    },
    inputFocused: { borderColor: theme.accent },
    passwordWrap: { flexDirection: 'row', alignItems: 'center', paddingVertical: 0 },
    passwordInput: { flex: 1, color: theme.text, fontSize: 15, paddingVertical: 12 },
    toggle: { color: theme.accent, fontSize: 13, fontWeight: '600', paddingLeft: 10 },
    errorBox: { borderWidth: 1, borderColor: theme.danger, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
    errorText: { color: theme.danger, fontSize: 12, lineHeight: 17 },
    button: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', justifyContent: 'center', marginTop: 4 },
    buttonDisabled: { opacity: 0.45 },
    buttonPressed: { opacity: 0.85 },
    buttonText: { fontSize: 16, fontWeight: '700' },
    footer: { color: theme.quiet, fontSize: 11, textAlign: 'center', marginTop: 22, lineHeight: 16 },
  });
}
