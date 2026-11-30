import { useEffect, useMemo, useState } from 'react';
import EventSource from 'react-native-sse';

import { apiFetch } from '@/lib/api';
import { getApiBaseUrl } from '@/lib/config';
import { openMrpcTickWebSocket } from '@/lib/metarpc-tick-ws';
import {
  TICK_ESTIMATE_MAX_AGE_MS,
  TICK_STREAM_LIVE_MS,
  TICK_STREAM_RETRY_MS,
} from '@/lib/live-tick-timing';

export type TickTarget = { accountId: string; symbol: string };
export type LiveTick = { bid: number; ask: number; source: 'stream' | 'poll'; receivedAt: number };

export function tickKey(accountId: string, symbol: string) {
  return JSON.stringify([accountId, symbol.trim()]);
}

const POLL_THROTTLE_MS = 150;

export function useLiveTicks(token: string | null, targets: TickTarget[]) {
  const [ticks, setTicks] = useState<Record<string, LiveTick>>({});
  const targetKey = useMemo(() => JSON.stringify(
    [...new Set(targets.map((target) => tickKey(target.accountId, target.symbol)))].sort(),
  ), [targets]);

  useEffect(() => {
    if (!token) {
      setTicks({});
      return;
    }
    const keys: string[] = JSON.parse(targetKey);
    if (keys.length === 0) return;

    const cleanupStreams = keys.map((key) => {
      const [accountId, symbol]: [string, string] = JSON.parse(key);
      const query = `accountId=${encodeURIComponent(accountId)}&symbol=${encodeURIComponent(symbol)}`;
      let stream: EventSource | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let pollFlush: ReturnType<typeof setTimeout> | undefined;
      let pollPending: LiveTick | undefined;
      let closeMrpc: (() => void) | undefined;
      let sseActive = false;
      let mrpcLive = false;
      let stopped = false;
      let lastMessage = Date.now();
      let startedAt = Date.now();
      let retryDelay = TICK_STREAM_RETRY_MS;

      const publishTick = (tick: LiveTick, throttlePoll: boolean) => {
        if (stopped) return;
        if (!throttlePoll) {
          setTicks((previous) => ({ ...previous, [key]: tick }));
          return;
        }
        if (mrpcLive && Date.now() - lastMessage < TICK_STREAM_LIVE_MS) return;
        pollPending = tick;
        if (pollFlush) return;
        pollFlush = setTimeout(() => {
          pollFlush = undefined;
          const next = pollPending;
          pollPending = undefined;
          if (next && !stopped) setTicks((previous) => ({ ...previous, [key]: next }));
        }, POLL_THROTTLE_MS);
      };

      const clearTick = () => {
        setTicks((previous) => {
          if (!previous[key]) return previous;
          const next = { ...previous };
          delete next[key];
          return next;
        });
      };

      const stopSse = () => {
        sseActive = false;
        if (pollFlush) clearTimeout(pollFlush);
        pollFlush = undefined;
        pollPending = undefined;
        stream?.close();
        stream = undefined;
      };

      const reconnectSse = () => {
        if (stopped || retry || !sseActive) return;
        stream?.close();
        stream = undefined;
        if (pollFlush) clearTimeout(pollFlush);
        pollFlush = undefined;
        pollPending = undefined;
        retry = setTimeout(() => {
          retry = undefined;
          connectSse();
        }, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15_000);
      };

      const connectSse = () => {
        if (stopped || !sseActive) return;
        lastMessage = Date.now();
        startedAt = lastMessage;
        stream = new EventSource(`${getApiBaseUrl()}/strategies/tick-stream?${query}`, {
          headers: { Authorization: `Bearer ${token}` },
          pollingInterval: 0,
        });
        stream.addEventListener('message', (event) => {
          if (!event.data) return;
          try {
            const value: unknown = JSON.parse(event.data);
            if (!value || typeof value !== 'object') return;
            if ('type' in value && (value.type === 'error' || value.type === 'ready')) {
              if (value.type === 'error') {
                reconnectSse();
              }
              return;
            }
            lastMessage = Date.now();
            if (!('bid' in value) || !('ask' in value) || !('source' in value)
              || typeof value.bid !== 'number' || typeof value.ask !== 'number'
              || !Number.isFinite(value.bid) || !Number.isFinite(value.ask)
              || (value.source !== 'stream' && value.source !== 'poll')) return;
            retryDelay = TICK_STREAM_RETRY_MS;
            const tick: LiveTick = {
              bid: value.bid,
              ask: value.ask,
              source: value.source,
              receivedAt: Date.now(),
            };
            publishTick(tick, tick.source === 'poll');
          } catch {
            /* ignore malformed tick */
          }
        });
        stream.addEventListener('error', reconnectSse);
      };

      const startSseFallback = () => {
        if (stopped || sseActive) return;
        sseActive = true;
        connectSse();
      };

      const startMrpc = async () => {
        if (stopped) return;
        try {
          const creds = await apiFetch<{ url: string; symbol: string }>(
            `/strategies/tick-stream/mrpc-ws-url?${query}`,
            { token, skipLoader: true },
          );
          if (stopped) return;
          closeMrpc?.();
          mrpcLive = false;
          closeMrpc = openMrpcTickWebSocket({
            url: creds.url,
            symbol: creds.symbol,
            onTick: (frame) => {
              mrpcLive = true;
              lastMessage = Date.now();
              retryDelay = TICK_STREAM_RETRY_MS;
              publishTick(
                {
                  bid: frame.bid,
                  ask: frame.ask,
                  source: 'stream',
                  receivedAt: Date.now(),
                },
                false,
              );
            },
            onDead: () => {
              mrpcLive = false;
              startSseFallback();
            },
          });
        } catch {
          startSseFallback();
        }
      };

      void startMrpc();

      const watchdog = setInterval(() => {
        if (sseActive && (Date.now() - lastMessage >= 12_000 || Date.now() - startedAt >= 300_000)) {
          reconnectSse();
        }
      }, 1_000);

      return () => {
        stopped = true;
        clearInterval(watchdog);
        if (retry) clearTimeout(retry);
        closeMrpc?.();
        stopSse();
      };
    });

    const expiry = setInterval(() => {
      setTicks((previous) => {
        const fresh = Object.entries(previous).filter(
          ([, tick]) => Date.now() - tick.receivedAt < TICK_ESTIMATE_MAX_AGE_MS,
        );
        return fresh.length === Object.keys(previous).length ? previous : Object.fromEntries(fresh);
      });
    }, 1_000);

    return () => {
      clearInterval(expiry);
      cleanupStreams.forEach((cleanup) => cleanup());
    };
  }, [targetKey, token]);

  return ticks;
}