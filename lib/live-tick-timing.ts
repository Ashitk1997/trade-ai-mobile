/** Match web hybrid positions — how long a tick stays usable for P/L estimates. */
export const TICK_ESTIMATE_MAX_AGE_MS = 12_000;

/** Stream considered live for badge when younger than this. */
export const TICK_STREAM_LIVE_MS = 5_000;

/** UI refresh cadence between broker syncs (web uses 150ms throttle). */
export const TICK_UI_REFRESH_MS = 100;

/** SSE reconnect backoff (first retry). */
export const TICK_STREAM_RETRY_MS = 800;