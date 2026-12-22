import { useEffect, useRef, useState, type ComponentRef } from 'react';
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

  const phoneRef = useRef<ComponentRef<typeof TextInput>>(null);

  const { signIn, register, notice, clearNotice } = useAuth();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  /** Login: email or mobile number. Create account: email (optional when a mobile number is given). */
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [focused, setFocused] = useState<'email' | 'phone' | 'password' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // The app signed itself out (a ban with the message shown): say why, once.
  useEffect(() => {
    if (!notice) return;
    setError(notice);
    clearNotice();
  }, [notice, clearNotice]);

  const isRegister = mode === 'register';
  const canSubmit = Boolean((isRegister ? email.trim() || phone.trim() : email.trim()) && password) && !busy;

  function switchMode(next: 'login' | 'register') {
    setMode(next);
    setError('');
  }

  async function onSubmit() {
    if (!canSubmit) return;
    if (isRegister) {
      const problem = passwordProblem(password);
      if (problem) {
        setError(problem);
        return;
      }
    }
    setBusy(true);
    setError('');
    try {
      if (isRegister) await register({ email, phone, password });
      else await signIn(email.trim(), password);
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
      <View pointerEvents="none" style={[styles.glowSmall, { backgroundColor: colors.accent }]} />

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
          <View pointerEvents="none" style={[styles.cardStripe, { backgroundColor: colors.accent }]} />
          <View style={styles.tabs} accessibilityRole="tablist">
            {(['login', 'register'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => switchMode(m)}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === m }}
                style={[styles.tab, mode === m && { backgroundColor: colors.accent }]}
              >
                <Text style={[styles.tabText, mode === m && { color: colors.bg }]}>
                  {m === 'login' ? 'Sign in' : 'Create account'}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.title}>{isRegister ? 'Create your account' : 'Welcome back'}</Text>
          <Text style={styles.subtitle}>
            {isRegister
              ? 'Use an email, a mobile number, or both. Your free trial starts right away.'
              : 'Sign in with the same account you use on the web.'}
          </Text>

          <View style={styles.field}>
            <Text style={styles.label}>{isRegister ? 'Email (optional if you add a mobile number)' : 'Email or mobile number'}</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete={isRegister ? 'email' : 'username'}
              keyboardType="email-address"
              textContentType={isRegister ? 'emailAddress' : 'username'}
              returnKeyType="next"
              onSubmitEditing={() => (isRegister ? phoneRef.current?.focus() : passwordRef.current?.focus())}
              onFocus={() => setFocused('email')}
              onBlur={() => setFocused(null)}
              placeholder={isRegister ? 'you@example.com' : 'you@example.com or 98765 43210'}
              placeholderTextColor={colors.quiet}
              style={[styles.input, focused === 'email' && styles.inputFocused]}
            />
          </View>

          {isRegister ? (
            <View style={styles.field}>
              <Text style={styles.label}>Mobile number (optional if you add an email)</Text>
              <View style={[styles.input, styles.passwordWrap, focused === 'phone' && styles.inputFocused]}>
                <Text style={styles.prefix}>+91</Text>
                <TextInput
                  ref={phoneRef}
                  value={phone}
                  onChangeText={setPhone}
                  autoComplete="tel"
                  keyboardType="phone-pad"
                  textContentType="telephoneNumber"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                  onFocus={() => setFocused('phone')}
                  onBlur={() => setFocused(null)}
                  placeholder="98765 43210"
                  placeholderTextColor={colors.quiet}
                  maxLength={24}
                  style={styles.passwordInput}
                />
              </View>
              <Text style={styles.hint}>Another country? Type the number with + and its code.</Text>
            </View>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>Password</Text>
            <View style={[styles.input, styles.passwordWrap, focused === 'password' && styles.inputFocused]}>
              <TextInput
                ref={passwordRef}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoComplete={isRegister ? 'new-password' : 'password'}
                textContentType={isRegister ? 'newPassword' : 'password'}
                returnKeyType="go"
                onSubmitEditing={() => void onSubmit()}
                onFocus={() => setFocused('password')}
                onBlur={() => setFocused(null)}
                placeholder={isRegister ? '6+ characters' : '••••••••'}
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
            {isRegister ? (
              <Text style={styles.hint}>At least 6 characters with upper and lower case letters, a number and a symbol.</Text>
            ) : null}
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
              { backgroundColor: colors.accent, shadowColor: colors.accent },
              !canSubmit && styles.buttonDisabled,
              pressed && canSubmit && styles.buttonPressed,
            ]}
          >
            {busy ? <ActivityIndicator color={colors.bg} /> : <Text style={[styles.buttonText, { color: colors.bg }]}>{isRegister ? 'Create account' : 'Sign in'}</Text>}
          </Pressable>
        </View>

        <View style={styles.trust}>
          {['Encrypted login', 'MT4 · MT5', 'India options'].map((item) => (
            <View key={item} style={styles.trustItem}>
              <View style={[styles.trustDot, { backgroundColor: colors.accent }]} />
              <Text style={styles.trustText}>{item}</Text>
            </View>
          ))}
        </View>

        <Pressable onPress={() => switchMode(isRegister ? 'login' : 'register')} hitSlop={8} style={styles.switchLink}>
          <Text style={styles.switchText}>
            {isRegister ? 'Already have an account? ' : 'New here? '}
            <Text style={{ color: colors.accent, fontWeight: '700' }}>{isRegister ? 'Sign in' : 'Create an account'}</Text>
          </Text>
        </Pressable>

        <Text style={styles.footer}>
          App {getAppVersionLabel()}
          {/* Server address only in development builds, never in a release APK. */}
          {__DEV__ ? `\n${getApiBaseUrl()}` : ''}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** Same rule as the API (RegisterDto), checked here so the customer sees it before sending. */
function passwordProblem(password: string): string | null {
  if (password.length < 6) return 'Password must be at least 6 characters.';
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z\d]/.test(password)) {
    return 'Password must include upper and lower case letters, a number and a symbol.';
  }
  return null;
}

function createStyles(theme: ThemeColors) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: theme.bg, overflow: 'hidden' },
    glow: { position: 'absolute', width: 360, height: 360, borderRadius: 180, opacity: 0.09 },
    glowTop: { top: -170, right: -120 },
    glowBottom: { bottom: -200, left: -150 },
    glowSmall: { position: 'absolute', width: 140, height: 140, borderRadius: 70, opacity: 0.06, top: '38%', left: -60 },
    cardStripe: { position: 'absolute', top: 0, left: 40, right: 40, height: 2, borderBottomLeftRadius: 2, borderBottomRightRadius: 2, opacity: 0.8 },
    trust: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14, marginTop: 18 },
    trustItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    trustDot: { width: 5, height: 5, borderRadius: 3 },
    trustText: { color: theme.muted, fontSize: 11, fontWeight: '600' },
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
    brandName: { color: theme.text, fontSize: 28, fontWeight: '800', letterSpacing: -0.3 },
    tagline: { color: theme.accent, fontSize: 12, fontWeight: '600', letterSpacing: 1.2, marginTop: 4 },
    card: {
      width: '100%',
      maxWidth: 420,
      backgroundColor: theme.panel,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: theme.line,
      overflow: 'hidden',
      padding: 22,
      gap: 14,
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 10 },
      elevation: 6,
    },
    title: { color: theme.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.3, textAlign: 'center', marginTop: 4 },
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
    errorBox: { borderWidth: 1, borderColor: theme.danger, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: theme.bg },
    errorText: { color: theme.danger, fontSize: 12, lineHeight: 17 },
    button: {
      borderRadius: 14, paddingVertical: 15, alignItems: 'center', justifyContent: 'center', marginTop: 4,
      shadowOpacity: 0.4, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 5,
    },
    buttonDisabled: { opacity: 0.45 },
    buttonPressed: { opacity: 0.85 },
    buttonText: { fontSize: 16, fontWeight: '800', letterSpacing: 0.3 },
    tabs: { flexDirection: 'row', backgroundColor: theme.bg, borderRadius: 12, borderWidth: 1, borderColor: theme.line, padding: 3 },
    tab: { flex: 1, borderRadius: 9, paddingVertical: 9, alignItems: 'center' },
    tabText: { color: theme.muted, fontSize: 13, fontWeight: '700' },
    prefix: { color: theme.muted, fontSize: 15, paddingRight: 8, marginRight: 8, borderRightWidth: 1, borderRightColor: theme.line },
    hint: { color: theme.quiet, fontSize: 11, lineHeight: 15 },
    switchLink: { marginTop: 18 },
    switchText: { color: theme.muted, fontSize: 13, textAlign: 'center' },
    footer: { color: theme.quiet, fontSize: 11, textAlign: 'center', marginTop: 22, lineHeight: 16 },
  });
}
