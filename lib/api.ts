import { trackApiLoaderEnd, trackApiLoaderStart } from './api-loader';
import { getApiBaseUrl } from './config';

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function parseMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    const raw = body.message;
    if (Array.isArray(raw)) return raw.join(' ');
    if (typeof raw === 'string' && raw.trim()) return raw;
  } catch {
    // ignore
  }
  return response.statusText || 'Request failed';
}

export type ApiFetchOptions = RequestInit & {
  token?: string | null;
  /** Background polls — do not show the global top loader. */
  skipLoader?: boolean;
};

export async function apiFetch<T>(path: string, options: ApiFetchOptions = {}): Promise<T> {
  const { token, headers, skipLoader, ...rest } = options;
  const base = getApiBaseUrl();
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  let response: Response;
  if (!skipLoader) trackApiLoaderStart();
  try {
    response = await fetch(url, {
      ...rest,
      headers: {
        Accept: 'application/json',
        ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(headers as Record<string, string> | undefined),
      },
    });
  } catch {
    throw new ApiError(
      /localhost|127\.0\.0\.1/i.test(base)
        ? 'Cannot reach API. APK/phone cannot use localhost — set EXPO_PUBLIC_API_URL in .env to your live API URL, then npm run apk:release again.'
        : `Cannot reach API at ${base}. If Expo Go works but APK does not, rebuild APK after updating .env (tunnel URLs expire).`,
      0,
    );
  } finally {
    if (!skipLoader) trackApiLoaderEnd();
  }
  if (!response.ok) {
    throw new ApiError(await parseMessage(response), response.status);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}