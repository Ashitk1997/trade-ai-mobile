import { useEffect, useMemo, useRef, useState } from 'react';
import EventSource from 'react-native-sse';

import { getApiBaseUrl } from '@/lib/config';
import { dedupeTickStreamTargets } from '@/lib/dedupe-tick-stream-targets';
import {
  TICK_ESTIMATE_MAX_AGE_MS,
  TICK_STREAM_RETRY_MS,
  TICK_UI_THROTTLE_MS,
} from '@/lib/live-tick-timing';

export type TickTarget = { accountId: string; symbol: string };
export type LiveTick = { bid: number; ask: number; source: 'stream' | 'poll'; receivedAt: number };

export function tickKey(accountId: string, symbol: string) {
  return JSON.stringify([accountId, symbol.trim()]);
}

/** Chart / lightweight consumers — same SSE handling as web hybrid positions. */
export function useLiveTicks(token: string | null, targets: TickTarget[]) {
  const [ticks, setTicks] = useState<Record<string, LiveTick>>({});
  const ticksRef = useRef<Record<string, LiveTick>>({});
  const [revision, setRevision] = useState(0);
  const streamTargets = useMemo(() => dedupeTickStreamTargets(targets), [targets]);
  const targetKey = useMemo(
    () => JSON.stringify(streamTargets.map((target) => tickKey(target.accountId, target.symbol)).sort()),
    [streamTargets],
  );

  useEffect(() => {
    if (!token) {
      ticksRef.current = {};
      setTicks({});
      return;
    }
    const keys: string[] = JSON.parse(targetKey);
    if (keys.length === 0) return;

    let uiTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleFlush = () => {
      if (uiTimer) return;
      uiTimer = setTimeout(() => {
        uiTimer = undefined;
        setTicks({ ...ticksRef.current });
        setRevision((n) => n + 1);
      }, TICK_UI_THROTTLE_MS);
    };

    const cleanupStreams = keys.map((key) => {
      const [accountId, symbol]: [string, string] = JSON.parse(key);
      const query = `accountId=${encodeURIComponent(accountId)}&symbol=${encodeURIComponent(symbol)}`;
      let stream: EventSource | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let stopped = false;
      let lastMessage = Date.now();
      let startedAt = Date.now();
      let retryDelay = TICK_STREAM_RETRY_MS;

      const commitTick = (tick: LiveTick) => {
        ticksRef.current = { ...ticksRef.current, [key]: tick };
        scheduleFlush();
      };

      const reconnect = () => {
        if (stopped || retry) return;
        stream?.close();
        stream = undefined;
        retry = setTimeout(() => {
          retry = undefined;
          connect();
        }, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15_000);
      };

      const connect = () => {
        if (stopped) return;
        lastMessage = Date.now();
        startedAt = lastMessage;
        stream = new EventSource(`${getApiBaseUrl()}/strategies/tick-stream?${query}`, {
          headers: { Authorization: `Bearer ${token}` },
          pollingInterval: 0,
        });
        stream.addEventListener('message', (event) => {
          if (!event.data) return;
          try {
            const payload = JSON.parse(event.data) as {
              type?: string;
              bid?: number;
              ask?: number;
              source?: string;
            };
            if (payload.type === 'ready') return;
            if (payload.type === 'error') {
              const next = { ...ticksRef.current };
              delete next[key];
              ticksRef.current = next;
              scheduleFlush();
              reconnect();
              return;
            }
            lastMessage = Date.now();
            if (typeof payload.bid !== 'number' || typeof payload.ask !== 'number') return;
            retryDelay = TICK_STREAM_RETRY_MS;
            const source = payload.source === 'stream' || payload.source === 'poll' ? payload.source : 'poll';
            commitTick({
              bid: payload.bid,
              ask: payload.ask,
              source,
              receivedAt: Date.now(),
            });
          } catch {
            /* ignore */
          }
        });
        stream.addEventListener('error', reconnect);
      };

      connect();

      const watchdog = setInterval(() => {
        if (Date.now() - lastMessage >= 12_000 || Date.now() - startedAt >= 300_000) reconnect();
      }, 1_000);

      return () => {
        stopped = true;
        clearInterval(watchdog);
        if (retry) clearTimeout(retry);
        stream?.close();
      };
    });

    const expiry = setInterval(() => {
      let changed = false;
      const next = { ...ticksRef.current };
      for (const [key, tick] of Object.entries(next)) {
        if (Date.now() - tick.receivedAt >= TICK_ESTIMATE_MAX_AGE_MS) {
          delete next[key];
          changed = true;
        }
      }
      if (changed) {
        ticksRef.current = next;
        scheduleFlush();
      }
    }, 1_000);

    return () => {
      clearInterval(expiry);
      if (uiTimer) clearTimeout(uiTimer);
      cleanupStreams.forEach((cleanup) => cleanup());
      const keySet = new Set(keys);
      const next = Object.fromEntries(Object.entries(ticksRef.current).filter(([k]) => keySet.has(k)));
      ticksRef.current = next;
      setTicks(next);
    };
  }, [targetKey, token]);

  return useMemo(() => ticks, [ticks, revision]);
}