import { stopValid } from '@/lib/ichimoku-options';

/** A strategy as the add forms need it (alerts and auto trade send the same fields). */
export type PickableStrategy = {
  id: string; name: string; side: string; summary?: string;
  timeframes?: number[]; evenLots?: boolean; /** Its exits depend on the lots (Ichimoku Cloud); any number works. */ sellsByLots?: boolean; defaultSlBuffer?: number; expiryDayOnly?: string[];
  /** Auto trade only: entry end times to choose from (the first is the default). */
  entryUntil?: string[];
  /** Its stop does not come from a pattern, so the SL buffer is not used. */
  noSlBuffer?: boolean;
  /** The opposite call closes the open trade and buys the other side. */
  reverses?: boolean;
  /** The user cannot choose another SL or target. */
  fixedTarget?: boolean;
  /** Auto trade only, not in India alerts. */
  tradeOnly?: boolean;
  /** Needs a plan feature this user does not have. */
  locked?: boolean;
  feature?: string;
};
/** What the form holds per index, as typed. An empty buffer means each strategy's own. */
export type IndexPickInput = { on: boolean; lots: string; buffer: string; /** Auto trade: SL in index points, as typed; empty = each strategy's own. */ stop?: string };
export type IndexPicks = Record<string, IndexPickInput>;
/** What the form holds per strategy. */
export type StrategyPicks = Record<string, { on: boolean; timeframe: number; until?: string }>;
/** One row to add: a strategy on an index. */
export type Combo = {
  label: string; strategyId: string; underlying: string; timeframe: number; lots: number; slBufferPoints: number;
  /** Lots were raised to an even number, because this strategy sells half at TP1. */
  lotsRaised: boolean;
  entryUntil?: string;
  /** Auto trade only, not in India alerts. */
  tradeOnly?: boolean;
  fixedTarget?: boolean;
  /** Auto trade only: the user's SL in index points. */
  stopPoints?: number;
};

/** 15 minutes when the strategy allows it, else its first timeframe. */
export const defaultTimeframe = (strategy: PickableStrategy, all: number[]) => {
  const allowed = strategy.timeframes?.length ? strategy.timeframes : all;
  return allowed.includes(15) ? 15 : allowed[0];
};

/** `initial` (else the first strategy) ticked, each with its default timeframe. */
export function initialStrategies(strategies: PickableStrategy[], all: number[], initial?: string): StrategyPicks {
  const first = strategies.some((s) => s.id === initial && !s.locked) ? initial : strategies.find((s) => !s.locked)?.id;
  return Object.fromEntries(strategies.map((s) => [s.id, {
    on: s.id === first, timeframe: defaultTimeframe(s, all), ...(s.entryUntil?.length ? { until: s.entryUntil[0] } : {}),
  }]));
}

/** The first index ticked, 1 lot each, SL buffer empty (each strategy's own). */
export function initialPicks(underlyings: string[]): IndexPicks {
  return Object.fromEntries(underlyings.map((u, i) => [u, { on: i === 0, lots: '1', buffer: '' }]));
}

/** Lots must be a multiple of this: 2 when half is sold at TP1. */
export const lotStep = (strategy: Pick<PickableStrategy, 'evenLots'>) => (strategy.evenLots ? 2 : 1);

/** Every ticked strategy on every ticked index. Lots go up to the next number the strategy can sell in its parts. */
export function combos(strategies: PickableStrategy[], picked: StrategyPicks, underlyings: string[], picks: IndexPicks): Combo[] {
  const chosen = strategies.filter((s) => picked[s.id]?.on && !s.locked);
  const indices = underlyings.filter((u) => picks[u]?.on);
  return chosen.flatMap((strategy) => indices.map((underlying) => {
    const typed = Number(picks[underlying].lots);
    const lots = Math.ceil(typed / lotStep(strategy)) * lotStep(strategy);
    const buffer = picks[underlying].buffer.trim();
    return {
      label: chosen.length > 1 ? `${strategy.name} · ${underlying}` : underlying,
      strategyId: strategy.id, underlying, timeframe: picked[strategy.id].timeframe,
      lots,
      slBufferPoints: strategy.noSlBuffer ? 0 : buffer ? Number(buffer) : strategy.defaultSlBuffer ?? 0,
      lotsRaised: lots !== typed,
      ...(strategy.entryUntil?.length ? { entryUntil: picked[strategy.id].until ?? strategy.entryUntil[0] } : {}),
      ...(strategy.tradeOnly ? { tradeOnly: true } : {}),
      ...(strategy.fixedTarget ? { fixedTarget: true } : Number(picks[underlying].stop) ? { stopPoints: Number(picks[underlying].stop) } : {}),
    };
  }));
}

/** At least one strategy and index, whole lots and a number (or nothing) for each SL buffer. */
export function picksValid(picked: StrategyPicks, underlyings: string[], picks: IndexPicks): boolean {
  const on = underlyings.filter((u) => picks[u]?.on);
  return Object.values(picked).some((s) => s.on) && on.length > 0 && on.every((u) => /^[1-9]\d*$/.test(picks[u].lots.trim())
    && (picks[u].buffer.trim() === '' || /^\d+(\.\d+)?$/.test(picks[u].buffer.trim())) && stopValid(picks[u].stop ?? ''));
}

/** For the index picker: expiry-day-only strategies per index, and those that need even lots. */
export function pickerNotes(strategies: PickableStrategy[], picked: StrategyPicks) {
  const chosen = strategies.filter((s) => picked[s.id]?.on);
  const expiryNotes: Record<string, string[]> = {};
  for (const s of chosen) for (const u of s.expiryDayOnly ?? []) (expiryNotes[u] ??= []).push(s.name);
  return { expiryNotes, evenNote: chosen.filter((s) => s.evenLots).map((s) => s.name), byLotsNote: chosen.filter((s) => s.sellsByLots).map((s) => s.name) };
}

/** Says which rows got more lots. */
export function raisedNote(rows: Combo[]): string {
  const raised = rows.filter((row) => row.lotsRaised);
  return raised.length
    ? `${raised.map((row) => `${row.label}: ${row.lots} lots`).join(', ')} (raised, because these strategies sell in 2 equal parts).`
    : '';
}

/** The fields both APIs take for a row. */
export const rowBody = (row: Combo) => ({
  strategyId: row.strategyId, underlying: row.underlying, timeframe: row.timeframe, lots: row.lots, slBufferPoints: row.slBufferPoints,
  ...(row.entryUntil ? { entryUntil: row.entryUntil } : {}),
});

/**
 * Adds the rows one request each, so a row that is already there does not stop the others.
 * Returns the message to show: what was added, and why any row was not.
 */
export async function addForEach(rows: Combo[], send: (row: Combo) => Promise<unknown>, label = '') {
  const added: string[] = [];
  const failed: string[] = [];
  for (const row of rows) {
    try {
      await send(row);
      added.push(row.label);
    } catch (error) {
      failed.push(`${label ? `${label} · ` : ''}${row.label}: ${error instanceof Error ? error.message : 'Request failed.'}`);
    }
  }
  return {
    added,
    notice: added.length ? `${label || 'Added'}${label ? ' added' : ''} for ${added.join(', ')}.` : '',
    error: failed.join(' '),
  };
}

/** Changes rows one request each, so one that is refused does not stop the others. Returns the message to show. */
export async function changeEach<T>(rows: T[], nameOf: (row: T) => string, send: (row: T) => Promise<unknown>, done: string) {
  let changed = 0;
  const failed: string[] = [];
  for (const row of rows) {
    try {
      await send(row);
      changed += 1;
    } catch (error) {
      failed.push(`${nameOf(row)}: ${error instanceof Error ? error.message : 'Request failed.'}`);
    }
  }
  return { notice: changed ? `${done}: ${changed} ${changed === 1 ? 'strategy' : 'strategies'} changed.` : '', error: failed.join(' ') };
}

/** Several results in one message. */
export function joinResults(...results: Array<{ added?: string[]; notice: string; error: string }>) {
  return {
    added: results.flatMap((r) => r.added ?? []),
    notice: results.map((r) => r.notice).filter(Boolean).join(' '),
    error: results.map((r) => r.error).filter(Boolean).join(' '),
  };
}
