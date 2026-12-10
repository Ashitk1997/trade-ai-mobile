import { io, Socket } from 'socket.io-client';

import { positionsSocketIoOptions } from '@/lib/socket-connect-options';

export type PositionsHydratePayload = {
  accountId?: string | null;
  positions?: unknown[];
  pendingOrders?: unknown[];
  summary?: {
    totalPositions?: number;
    totalFloatingProfit?: number;
    connectedAccounts?: number;
  };
};

export type PositionsRealtimeHandlers = {
  onReady?: () => void;
  onHydrate?: (payload: PositionsHydratePayload) => void;
  onPositionsSnapshot?: (payload: { accountId?: string; positions?: unknown[] }) => void;
  onPositionOpened?: (payload: Record<string, unknown>) => void;
  onPositionUpdated?: (payload: Record<string, unknown>) => void;
  onPositionClosed?: (payload: { accountId?: string; ticket?: number }) => void;
  onPositionProfit?: (payload: { accountId?: string; ticket?: number; profit?: number; priceCurrent?: number }) => void;
  onPendingSnapshot?: (payload: { accountId?: string; orders?: unknown[] }) => void;
  onPendingUpdated?: (payload: Record<string, unknown>) => void;
  onPositionsSync?: (payload: { accountId?: string; reason?: string }) => void;
  onError?: (payload: { message?: string }) => void;
  onConnectionChange?: (connected: boolean) => void;
  onActivity?: () => void;
};

export type PositionsRealtimeConnection = {
  socket: Socket;
  subscribeAccount: (accountId: string) => void;
  unsubscribeAccount: (accountId: string) => void;
  requestHydrate: (accountId?: string) => void;
  requestSync: (accountId?: string) => void;
  close: () => void;
};

export function connectPositionsRealtime(
  token: string,
  handlers: PositionsRealtimeHandlers,
): PositionsRealtimeConnection {
  const { base, client } = positionsSocketIoOptions(token);
  const socket = io(`${base}/positions`, client);

  const touch = () => handlers.onActivity?.();

  socket.on('connect', () => handlers.onConnectionChange?.(true));
  socket.on('disconnect', () => handlers.onConnectionChange?.(false));
  socket.on('connect_error', () => handlers.onConnectionChange?.(false));
  socket.on('positions:ready', () => {
    touch();
    handlers.onReady?.();
  });
  socket.on('positions:hydrate', (payload) => {
    touch();
    handlers.onHydrate?.(payload as PositionsHydratePayload);
  });
  socket.on('positions:error', (payload) => {
    handlers.onError?.(payload as { message?: string });
  });
  socket.on('positions:snapshot', (payload) => {
    touch();
    handlers.onPositionsSnapshot?.(payload);
  });
  socket.on('positions:opened', (payload) => {
    touch();
    handlers.onPositionOpened?.(payload);
  });
  socket.on('positions:updated', (payload) => {
    touch();
    handlers.onPositionUpdated?.(payload);
  });
  socket.on('positions:closed', (payload) => {
    touch();
    handlers.onPositionClosed?.(payload);
  });
  socket.on('positions:profit', (payload) => {
    touch();
    handlers.onPositionProfit?.(payload);
  });
  socket.on('pending-orders:snapshot', (payload) => {
    touch();
    handlers.onPendingSnapshot?.(payload);
  });
  socket.on('pending-orders:updated', (payload) => {
    touch();
    handlers.onPendingUpdated?.(payload);
  });
  socket.on('positions:sync', (payload) => {
    touch();
    handlers.onPositionsSync?.(payload as { accountId?: string; reason?: string });
  });

  return {
    socket,
    subscribeAccount: (accountId: string) => {
      socket.emit('positions:subscribe-account', { accountId });
    },
    unsubscribeAccount: (accountId: string) => {
      socket.emit('positions:unsubscribe-account', { accountId });
    },
    requestHydrate: (accountId?: string) => {
      socket.emit('positions:hydrate', { accountId });
    },
    requestSync: (accountId?: string) => {
      socket.emit('positions:request-sync', accountId ? { accountId } : {});
    },
    close: () => {
      socket.removeAllListeners();
      socket.close();
    },
  };
}