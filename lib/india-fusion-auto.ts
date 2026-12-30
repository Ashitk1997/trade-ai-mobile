/**
 * Auto trade settings on the India Fusion AI page. They are the India auto trade strategies with id FUSION_AI (one per
 * index), so the Auto trade page shows the same rows and one setup is never traded twice.
 */
const FUSION_AI = 'FUSION_AI';
const TIMEFRAME = 5;
export const FUSION_AUTO_UNTIL = [{ value: '13:00', label: '1:00 PM' }, { value: '15:15', label: '3:15 PM' }];

export type FusionAutoRow = {
  _id: string; strategyId: string; underlying: string; timeframe: number; lots: number; enabled: boolean;
  mode?: 'PAPER' | 'LIVE'; entryUntil?: string; slTrail?: boolean; lastError?: string;
};
export type FusionAutoForm = {
  mode: 'PAPER' | 'LIVE'; entryUntil: string; slTrail: boolean;
  /** `lots` is what is typed, checked by fusionAutoProblem. */
  picks: Record<string, { on: boolean; lots: string }>;
};
/** The changes of one index. `create` comes first when the index was never added. */
export type FusionAutoChange = { underlying: string; id?: string; create?: Record<string, unknown>; patch: Record<string, unknown> };

export const fusionAutoRows = <T extends FusionAutoRow>(deployments: T[]): T[] =>
  deployments.filter((row) => row.strategyId === FUSION_AI && row.timeframe === TIMEFRAME);

/** The form as it runs now. Nothing running: the last picks and lots, always on paper. */
export function fusionAutoForm(rows: FusionAutoRow[], indices: readonly string[]): FusionAutoForm {
  const running = rows.filter((row) => row.enabled);
  const from = running.length ? running : rows;
  return {
    mode: running.some((row) => row.mode === 'LIVE') ? 'LIVE' : 'PAPER',
    entryUntil: from[0]?.entryUntil ?? FUSION_AUTO_UNTIL[0].value,
    slTrail: from.length > 0 && from.every((row) => row.slTrail),
    picks: Object.fromEntries(indices.map((index) => [index, {
      on: from.length ? from.some((row) => row.underlying === index) : index === indices[0],
      lots: String(rows.find((row) => row.underlying === index)?.lots ?? 1),
    }])),
  };
}

/** Why the form cannot be saved, or ''. `liveMaxLots`: the lot limit of live trading. */
export function fusionAutoProblem(form: FusionAutoForm, liveMaxLots: number): string {
  const on = Object.entries(form.picks).filter(([, pick]) => pick.on);
  if (!on.length) return 'Pick at least one index.';
  for (const [index, { lots }] of on) {
    if (!/^\d+$/.test(lots.trim()) || Number(lots) < 1 || Number(lots) > 1000) return `${index}: enter the lots, 1 or more.`;
    if (form.mode === 'LIVE' && Number(lots) > liveMaxLots) return `${index}: live trading is limited to ${liveMaxLots} lots. Raise it on the Auto trade page.`;
  }
  return '';
}

/** What to send so that the rows match the form; stopped indices first. Empty = nothing to save. */
export function fusionAutoChanges(form: FusionAutoForm, rows: FusionAutoRow[]): FusionAutoChange[] {
  const stops: FusionAutoChange[] = [];
  const starts: FusionAutoChange[] = [];
  for (const [underlying, pick] of Object.entries(form.picks)) {
    const row = rows.find((one) => one.underlying === underlying);
    if (!pick.on) {
      if (row?.enabled) stops.push({ underlying, id: row._id, patch: { enabled: false } });
      continue;
    }
    const lots = Number(pick.lots);
    const live = form.mode === 'LIVE' ? { mode: 'LIVE', confirmLive: true } : {};
    if (!row) {
      starts.push({
        underlying,
        create: { strategyId: FUSION_AI, underlying, timeframe: TIMEFRAME, lots, slBufferPoints: 0, entryUntil: form.entryUntil, slTrail: form.slTrail },
        patch: { enabled: true, ...live },
      });
      continue;
    }
    const patch: Record<string, unknown> = {
      ...(row.enabled ? {} : { enabled: true }),
      ...((row.mode ?? 'PAPER') === form.mode ? {} : form.mode === 'LIVE' ? live : { mode: 'PAPER' }),
      ...(row.lots === lots ? {} : { lots }),
      ...(row.entryUntil === form.entryUntil ? {} : { entryUntil: form.entryUntil }),
      ...(Boolean(row.slTrail) === form.slTrail ? {} : { slTrail: form.slTrail }),
    };
    if (Object.keys(patch).length) starts.push({ underlying, id: row._id, patch });
  }
  return [...stops, ...starts];
}

/** Indices that would start real orders, or place bigger ones, with this save. They need a confirmation. */
export function fusionAutoGoesLive(form: FusionAutoForm, rows: FusionAutoRow[]): string[] {
  if (form.mode !== 'LIVE') return [];
  return Object.entries(form.picks).filter(([underlying, pick]) => {
    const row = rows.find((one) => one.underlying === underlying);
    return pick.on && (!row || !row.enabled || row.mode !== 'LIVE' || Number(pick.lots) > row.lots);
  }).map(([underlying]) => underlying);
}

/** Sends the changes one by one. One index failing does not stop the others; returns the problems by index. */
export async function sendFusionAuto(
  changes: FusionAutoChange[], send: (path: string, method: string, body: unknown) => Promise<unknown>,
): Promise<string[]> {
  const problems: string[] = [];
  for (const change of changes) {
    try {
      const id = change.id ?? ((await send('deployments', 'POST', change.create)) as { _id: string })._id;
      await send(`deployments/${id}`, 'PATCH', change.patch);
    } catch (error) {
      problems.push(`${change.underlying}: ${error instanceof Error ? error.message : 'could not be saved.'}`);
    }
  }
  return problems;
}
