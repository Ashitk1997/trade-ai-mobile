import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { Card, PrimaryButton } from '@/components/ui';
import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import {
  changeEmail,
  changePassword,
  EMPTY_PROFILE_FORM,
  fetchProfile,
  profileToForm,
  removeAvatar,
  saveProfile,
  uploadAvatar,
  type ProfileForm,
  type UserProfile,
} from '@/lib/profile';

type Note = { tone: 'ok' | 'bad'; text: string } | null;

const FIELDS: { key: keyof ProfileForm; label: string; placeholder: string; keyboard?: 'phone-pad' | 'default'; caps?: 'none' | 'words' }[] = [
  { key: 'fullName', label: 'Full name', placeholder: 'Your name', caps: 'words' },
  { key: 'phone', label: 'Phone', placeholder: '+91 98765 43210', keyboard: 'phone-pad' },
  { key: 'dateOfBirth', label: 'Date of birth (YYYY-MM-DD)', placeholder: '1990-05-21', caps: 'none' },
  { key: 'telegramUsername', label: 'Telegram username', placeholder: '@username', caps: 'none' },
  { key: 'country', label: 'Country', placeholder: 'India', caps: 'words' },
  { key: 'city', label: 'City', placeholder: 'Pune', caps: 'words' },
  { key: 'timezone', label: 'Time zone', placeholder: 'Asia/Kolkata', caps: 'none' },
];

/** Photo, personal details and password for the signed-in user (mobile Profile screen). */
export function ProfileDetailsCard() {
  const { token, user, adoptToken } = useAuth();
  const { colors } = useAppTheme();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [form, setForm] = useState<ProfileForm>(EMPTY_PROFILE_FORM);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoNote, setPhotoNote] = useState<Note>(null);
  const [pw, setPw] = useState({ current: '', next: '', confirm: '' });
  const [pwBusy, setPwBusy] = useState(false);
  const [pwNote, setPwNote] = useState<Note>(null);
  const [em, setEm] = useState({ email: '', password: '' });
  const [emBusy, setEmBusy] = useState(false);
  const [emNote, setEmNote] = useState<Note>(null);

  const apply = useCallback((p: UserProfile) => {
    setProfile(p);
    setForm(profileToForm(p));
  }, []);

  useEffect(() => {
    if (!token) return;
    fetchProfile(token).then(apply).catch((e: unknown) => setLoadError(e instanceof Error ? e.message : 'Could not load your profile.'));
  }, [token, apply]);

  const dirty = profile !== null && (Object.keys(EMPTY_PROFILE_FORM) as (keyof ProfileForm)[]).some((k) => form[k] !== profile[k]);

  async function save() {
    setSaving(true);
    setNote(null);
    try {
      apply(await saveProfile(token, form));
      setNote({ tone: 'ok', text: 'Profile saved.' });
    } catch (e) {
      setNote({ tone: 'bad', text: e instanceof Error ? e.message : 'Save failed.' });
    } finally {
      setSaving(false);
    }
  }

  async function pickPhoto() {
    setPhotoNote(null);
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      setPhotoNote({ tone: 'bad', text: 'Allow photo access to upload a profile photo.' });
      return;
    }
    const pick = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (pick.canceled || !pick.assets[0]) return;
    const asset = pick.assets[0];
    if (asset.fileSize && asset.fileSize > 5 * 1024 * 1024) {
      setPhotoNote({ tone: 'bad', text: 'The image is larger than 5 MB.' });
      return;
    }
    setPhotoBusy(true);
    try {
      // Square crop from the picker, then shrink to 256×256 so the upload stays small.
      const side = Math.min(asset.width || 256, asset.height || 256);
      const ctx = ImageManipulator.manipulate(asset.uri);
      if (asset.width && asset.height && asset.width !== asset.height) {
        ctx.crop({ originX: (asset.width - side) / 2, originY: (asset.height - side) / 2, width: side, height: side });
      }
      ctx.resize({ width: 256, height: 256 });
      const rendered = await ctx.renderAsync();
      const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85, base64: true });
      if (!saved.base64) throw new Error('Could not read the image.');
      apply(await uploadAvatar(token, `data:image/jpeg;base64,${saved.base64}`));
      setPhotoNote({ tone: 'ok', text: 'Photo updated.' });
    } catch (e) {
      setPhotoNote({ tone: 'bad', text: e instanceof Error ? e.message : 'Upload failed.' });
    } finally {
      setPhotoBusy(false);
    }
  }

  function confirmRemove() {
    Alert.alert('Remove photo', 'Remove your profile photo?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setPhotoBusy(true);
          removeAvatar(token)
            .then((p) => { apply(p); setPhotoNote({ tone: 'ok', text: 'Photo removed.' }); })
            .catch((e: unknown) => setPhotoNote({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not remove the photo.' }))
            .finally(() => setPhotoBusy(false));
        },
      },
    ]);
  }

  async function submitPassword() {
    setPwNote(null);
    if (pw.next !== pw.confirm) {
      setPwNote({ tone: 'bad', text: 'The new passwords do not match.' });
      return;
    }
    setPwBusy(true);
    try {
      await changePassword(token, pw.current, pw.next);
      setPw({ current: '', next: '', confirm: '' });
      setPwNote({ tone: 'ok', text: 'Password changed. Use the new password next time you sign in.' });
    } catch (e) {
      setPwNote({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not change the password.' });
    } finally {
      setPwBusy(false);
    }
  }

  /** Empty email + password removes it (only offered when a mobile number is on the account). */
  async function submitEmail() {
    setEmNote(null);
    setEmBusy(true);
    try {
      const result = await changeEmail(token, em.email.trim(), em.password);
      setProfile(result.profile);
      setEm({ email: '', password: '' });
      await adoptToken(result.accessToken);
      setEmNote({
        tone: 'ok',
        text: result.profile.email
          ? `Email saved. You can now sign in with ${result.profile.email}.`
          : 'Email removed. Sign in with your mobile number.',
      });
    } catch (e) {
      setEmNote({ tone: 'bad', text: e instanceof Error ? e.message : 'Could not change the email.' });
    } finally {
      setEmBusy(false);
    }
  }

  const noteView = (n: Note) =>
    n ? <Text style={[styles.note, { color: n.tone === 'ok' ? colors.accent : colors.danger }]}>{n.text}</Text> : null;
  const input = { borderColor: colors.line, color: colors.text, backgroundColor: colors.bg };
  const letter = (profile?.fullName || user?.email || '?').slice(0, 1).toUpperCase();

  if (loadError) return <Card><Text style={{ color: colors.danger }}>{loadError}</Text></Card>;
  if (!profile) return <Card><ActivityIndicator color={colors.accent} /></Card>;

  return (
    <>
      <Card>
        <View style={styles.hero}>
          <Pressable onPress={() => void pickPhoto()} disabled={photoBusy} style={[styles.photo, { borderColor: colors.accent, backgroundColor: colors.accentDim }]}>
            {profile.avatarDataUrl ? (
              <Image source={{ uri: profile.avatarDataUrl }} style={styles.photoImg} />
            ) : (
              <Text style={[styles.photoLetter, { color: colors.accent }]}>{letter}</Text>
            )}
            <View style={[styles.photoBadge, { backgroundColor: colors.accent, borderColor: colors.panel }]}>
              {photoBusy ? <ActivityIndicator size="small" color={colors.bg} /> : <Text style={[styles.photoBadgeText, { color: colors.bg }]}>✎</Text>}
            </View>
          </Pressable>
          <View style={styles.heroText}>
            <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{profile.fullName || (profile.email ? profile.email.split('@')[0] : profile.phone)}</Text>
            <Text style={[styles.email, { color: colors.muted }]} numberOfLines={1}>
              {[profile.email, profile.phone].filter(Boolean).join(' · ')}
            </Text>
            {profile.createdAt ? <Text style={[styles.meta, { color: colors.quiet }]}>Joined {new Date(profile.createdAt).toLocaleDateString()}</Text> : null}
          </View>
        </View>
        <View style={styles.row}>
          <PrimaryButton label={profile.avatarDataUrl ? 'Change photo' : 'Upload photo'} variant="ghost" fill onPress={() => void pickPhoto()} disabled={photoBusy} />
          {profile.avatarDataUrl ? <PrimaryButton label="Remove" variant="danger" fill onPress={confirmRemove} disabled={photoBusy} /> : null}
        </View>
        {noteView(photoNote)}
      </Card>

      <Card>
        <Text style={[styles.section, { color: colors.text }]}>Personal details</Text>
        {FIELDS.map((f) => (
          <View key={f.key} style={styles.field}>
            <Text style={[styles.label, { color: colors.muted }]}>{f.label}</Text>
            <TextInput
              value={form[f.key]}
              onChangeText={(v) => setForm({ ...form, [f.key]: v })}
              placeholder={f.placeholder}
              placeholderTextColor={colors.quiet}
              keyboardType={f.keyboard ?? 'default'}
              autoCapitalize={f.caps ?? 'sentences'}
              autoCorrect={false}
              style={[styles.input, input]}
            />
          </View>
        ))}
        {noteView(note)}
        <PrimaryButton label="Save changes" onPress={() => void save()} disabled={!dirty || saving} loading={saving} />
      </Card>

      <Card>
        <Text style={[styles.section, { color: colors.text }]}>{profile.email ? 'Change email' : 'Add email'}</Text>
        <Text style={[styles.meta, { color: colors.quiet }]}>
          {profile.email
            ? `Current email: ${profile.email}. You sign in with your email or mobile number.`
            : 'Your account has no email yet. Add one to sign in with it and to get invoices by email.'}
        </Text>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.muted }]}>{profile.email ? 'New email' : 'Email'}</Text>
          <TextInput
            value={em.email}
            onChangeText={(v) => setEm({ ...em, email: v })}
            placeholder="you@example.com"
            placeholderTextColor={colors.quiet}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={[styles.input, input]}
          />
        </View>
        <View style={styles.field}>
          <Text style={[styles.label, { color: colors.muted }]}>Current password</Text>
          <TextInput value={em.password} onChangeText={(v) => setEm({ ...em, password: v })} secureTextEntry autoCapitalize="none" autoCorrect={false} style={[styles.input, input]} />
        </View>
        {noteView(emNote)}
        <PrimaryButton
          label={profile.email ? 'Change email' : 'Add email'}
          onPress={() => void submitEmail()}
          disabled={emBusy || !em.email.trim() || !em.password}
          loading={emBusy}
        />
        {profile.email && profile.phone ? (
          <PrimaryButton
            label="Remove email"
            variant="danger"
            onPress={() => void submitEmail()}
            disabled={emBusy || !em.password || Boolean(em.email.trim())}
          />
        ) : null}
      </Card>

      <Card>
        <Text style={[styles.section, { color: colors.text }]}>Change password</Text>
        {([['current', 'Current password'], ['next', 'New password'], ['confirm', 'Confirm new password']] as const).map(([key, label]) => (
          <View key={key} style={styles.field}>
            <Text style={[styles.label, { color: colors.muted }]}>{label}</Text>
            <TextInput value={pw[key]} onChangeText={(v) => setPw({ ...pw, [key]: v })} secureTextEntry autoCapitalize="none" autoCorrect={false} style={[styles.input, input]} />
          </View>
        ))}
        <Text style={[styles.meta, { color: colors.quiet }]}>At least 6 characters with upper and lower case letters, a number and a symbol.</Text>
        {noteView(pwNote)}
        <PrimaryButton label="Change password" onPress={() => void submitPassword()} disabled={pwBusy || !pw.current || !pw.next || !pw.confirm} loading={pwBusy} />
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  photo: { width: 84, height: 84, borderRadius: 42, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  photoImg: { width: 80, height: 80, borderRadius: 40 },
  photoLetter: { fontSize: 32, fontWeight: '800' },
  photoBadge: { position: 'absolute', right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  photoBadgeText: { fontSize: 13, fontWeight: '800' },
  heroText: { flex: 1, gap: 3 },
  name: { fontSize: 18, fontWeight: '800' },
  email: { fontSize: 12 },
  meta: { fontSize: 11, lineHeight: 16 },
  row: { flexDirection: 'row', gap: 8, marginTop: 6 },
  section: { fontSize: 15, fontWeight: '700' },
  field: { gap: 4 },
  label: { fontSize: 11, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 14 },
  note: { fontSize: 12 },
});
