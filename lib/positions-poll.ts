/** Broker position sync interval — live P/L between syncs from tick SSE (same as web). */
export const POSITIONS_STRUCTURE_POLL_MS = 5_000;

/** Match web HTTP/1.1 stream cap (one MetaRPC tick stream per unique account+symbol). */
export const MAX_TICK_STREAMS = 3;

export const POSITIONS_POLL_MS = POSITIONS_STRUCTURE_POLL_MS;