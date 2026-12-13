import { apiFetch } from '@/lib/api';

export type UserProfile = {
  id: string;
  email: string;
  role: string;
  createdAt?: string;
  avatarUpdatedAt: string | null;
  avatarDataUrl: string | null;
  fullName: string;
  phone: string;
  country: string;
  city: string;
  timezone: string;
  dateOfBirth: string;
  telegramUsername: string;
};

export type ProfileForm = Pick<UserProfile, 'fullName' | 'phone' | 'country' | 'city' | 'timezone' | 'dateOfBirth' | 'telegramUsername'>;

export const EMPTY_PROFILE_FORM: ProfileForm = { fullName: '', phone: '', country: '', city: '', timezone: '', dateOfBirth: '', telegramUsername: '' };

export function profileToForm(p: UserProfile): ProfileForm {
  return { fullName: p.fullName, phone: p.phone, country: p.country, city: p.city, timezone: p.timezone, dateOfBirth: p.dateOfBirth, telegramUsername: p.telegramUsername };
}

export const fetchProfile = (token: string | null) => apiFetch<UserProfile>('/users/me/profile', { token });

export const saveProfile = (token: string | null, form: ProfileForm) =>
  apiFetch<UserProfile>('/users/me/profile', { token, method: 'PATCH', body: JSON.stringify(form) });

export const uploadAvatar = (token: string | null, dataUrl: string) =>
  apiFetch<UserProfile>('/users/me/avatar', { token, method: 'PUT', body: JSON.stringify({ dataUrl }) });

export const removeAvatar = (token: string | null) => apiFetch<UserProfile>('/users/me/avatar', { token, method: 'DELETE' });

export const changePassword = (token: string | null, currentPassword: string, newPassword: string) =>
  apiFetch<{ ok: true }>('/users/me/password', { token, method: 'POST', body: JSON.stringify({ currentPassword, newPassword }) });

/** Add, change or (empty, with a mobile number on the account) remove the sign-in email. Returns a new token. */
export const changeEmail = (token: string | null, email: string, currentPassword: string) =>
  apiFetch<{ profile: UserProfile; accessToken: string }>('/users/me/email', {
    token,
    method: 'POST',
    body: JSON.stringify({ email, currentPassword }),
  });
