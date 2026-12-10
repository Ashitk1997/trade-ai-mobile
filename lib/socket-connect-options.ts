import { getApiBaseUrl } from '@/lib/config';

/** API base for Socket.IO (`/positions` namespace). */
export function resolvePositionsSocketBase(): string {
  const override = process.env.EXPO_PUBLIC_SOCKET_URL?.trim();
  if (override) return override.replace(/\/$/, '');
  return getApiBaseUrl().replace(/\/$/, '');
}

/** Tunnel / CDN quirks — polling first helps on strict mobile networks. */
export function positionsSocketIoOptions(token: string) {
  const base = resolvePositionsSocketBase();
  const isTunnel =
    /trycloudflare\.com|ngrok|cloudflare\.com/i.test(base)
    || base.startsWith('https://');

  return {
    base,
    client: {
      auth: { token },
      transports: ['polling', 'websocket'] as ('polling' | 'websocket')[],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 2_000,
      reconnectionDelayMax: 30_000,
      ...(isTunnel
        ? {
            extraHeaders: {
              'ngrok-skip-browser-warning': '1',
            },
          }
        : {}),
    },
  };
}