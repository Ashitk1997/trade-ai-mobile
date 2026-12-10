/** REST fallback interval when the positions WebSocket is down or stale. */
export const POSITIONS_FALLBACK_POLL_MS = 5_000;

/** No WS activity for this long ⇒ treat stream as failed and poll REST. */
export const POSITIONS_WS_STALE_MS = 12_000;

/** @deprecated No cap on position tick streams. */
export const MAX_TICK_STREAMS = 512;

/** @deprecated Use WebSocket + POSITIONS_FALLBACK_POLL_MS on failure. */
export const POSITIONS_STRUCTURE_POLL_MS = POSITIONS_FALLBACK_POLL_MS;

/** @deprecated Use POSITIONS_FALLBACK_POLL_MS. */
export const POSITIONS_POLL_MS = POSITIONS_FALLBACK_POLL_MS;