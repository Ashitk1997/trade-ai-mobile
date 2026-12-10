const MRPC_WS_STALE_MS = 5_000;

function normalizeUnixSeconds(time: number): number {
  if (!Number.isFinite(time)) return 0;
  if (time > 1e12) return Math.floor(time / 1000);
  return Math.floor(time);
}

export type MrpcTickFrame = { bid: number; ask: number; time?: number };

export function parseMrpcSymbolTickMessage(
  raw: string,
  expectedSymbol: string,
): MrpcTickFrame | undefined {
  let payload: {
    data?: { symbolTick?: { bid?: number; ask?: number; time?: number; symbol?: string } };
    error?: unknown;
  };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return undefined;
    payload = parsed as typeof payload;
  } catch {
    return undefined;
  }
  if (payload.error) return undefined;
  const tick = payload.data?.symbolTick;
  if (!tick) return undefined;
  const symbol = expectedSymbol.trim().toUpperCase();
  const wanted = expectedSymbol.trim().toUpperCase();
  const got = tick.symbol?.trim().toUpperCase();
  if (got && got !== wanted && !got.startsWith(wanted.replace(/M$/i, '')) && wanted !== got.replace(/M$/i, '')) {
    return undefined;
  }
  if (typeof tick.bid !== 'number' || typeof tick.ask !== 'number'
    || !Number.isFinite(tick.bid) || !Number.isFinite(tick.ask)
    || tick.bid <= 0 || tick.ask < tick.bid) return undefined;
  const time = typeof tick.time === 'number' ? normalizeUnixSeconds(tick.time) : undefined;
  return { bid: tick.bid, ask: tick.ask, ...(time ? { time } : {}) };
}

export type MrpcTickWsOptions = {
  url: string;
  symbol: string;
  onTick: (tick: MrpcTickFrame) => void;
  onDead?: () => void;
  retryMs?: number;
};

export function openMrpcTickWebSocket(options: MrpcTickWsOptions): () => void {
  const { url, symbol, onTick, onDead, retryMs = 2_000 } = options;
  let socket: WebSocket | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let lastTickAt = 0;
  let staleCheck: ReturnType<typeof setInterval> | undefined;

  const cleanupSocket = () => {
    if (staleCheck) clearInterval(staleCheck);
    staleCheck = undefined;
    socket?.close();
    socket = undefined;
  };

  const scheduleRetry = () => {
    if (stopped || retry) return;
    cleanupSocket();
    retry = setTimeout(() => {
      retry = undefined;
      connect();
    }, retryMs);
  };

  const connect = () => {
    if (stopped) return;
    lastTickAt = Date.now();
    cleanupSocket();
    try {
      socket = new WebSocket(url);
    } catch {
      scheduleRetry();
      return;
    }
    socket.onmessage = (event) => {
      const data = typeof event.data === 'string' ? event.data : String(event.data);
      const frame = parseMrpcSymbolTickMessage(data, symbol);
      if (!frame) return;
      lastTickAt = Date.now();
      onTick(frame);
    };
    socket.onerror = () => {
      socket?.close();
    };
    socket.onclose = () => {
      if (stopped) return;
      scheduleRetry();
    };
    staleCheck = setInterval(() => {
      if (stopped) return;
      if (lastTickAt > 0 && Date.now() - lastTickAt >= MRPC_WS_STALE_MS) {
        onDead?.();
      }
    }, 1_000);
  };

  connect();

  return () => {
    stopped = true;
    if (retry) clearTimeout(retry);
    cleanupSocket();
  };
}