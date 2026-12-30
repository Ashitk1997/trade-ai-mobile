/** What stands out in the user's own closed trades. The website has the same file: change both. */
export type AdviceSource = 'LIVE' | 'PAPER' | 'FOREX';
export type AdviceStrategy = { id: string; name: string; trades: number; wins: number; winRate: number; net: number; profitFactor?: number | null; returnPct?: number | null };
export type HourResult = { hour: number; trades: number; wins: number; net: number };
export type ExitResult = { reason: string; label: string; count: number; net: number };
export type Advice = { tone: 'bad' | 'good' | 'info'; title: string; text: string };

/** With fewer trades a win rate says little. */
export const ENOUGH = 20;
/** From this many trades a good result is worth pointing out. */
const MANY = 50;

const clock = (hour: number) => `${hour % 12 || 12}${hour % 24 < 12 ? ' am' : ' pm'}`;
export const hourText = (hour: number) => `${clock(hour)} – ${clock(hour + 1)}`;

/** Won so much less often than the backtest that chance hardly explains it (two standard errors). */
export function belowBacktest(row: { trades: number; wins: number }, backtestPct: number | undefined): boolean {
  if (backtestPct === undefined || row.trades < ENOUGH || backtestPct <= 0 || backtestPct >= 100) return false;
  const expected = backtestPct / 100;
  return row.wins / row.trades < expected - 2 * Math.sqrt((expected * (1 - expected)) / row.trades);
}

/** Suggestions only; nothing is switched off by the app. Most important first, at most four. */
export function adviceFor({ source, rows, hours, backtest, money }: {
  source: AdviceSource; rows: AdviceStrategy[]; hours: HourResult[]; backtest: (id: string) => number | undefined; money: (value: number) => string;
}): Advice[] {
  const list: Advice[] = [];
  const known = rows.filter((row) => row.id !== 'OTHER');
  const judged = known.filter((row) => row.trades >= ENOUGH);
  for (const row of judged.filter((one) => one.net < 0).sort((a, b) => a.net - b.net)) {
    const step = source === 'LIVE' ? 'Think about moving it to paper.' : source === 'PAPER' ? 'Keep it on paper, not live.' : 'Think about pausing it.';
    const often = row.winRate >= 50 ? ' It wins often, but its losses are bigger than its wins.' : '';
    list.push({ tone: 'bad', title: `${row.name} is losing`, text: `${money(row.net)} over ${row.trades} trades.${often} ${step}` });
  }
  for (const row of judged) {
    const past = backtest(row.id);
    if (belowBacktest(row, past)) {
      list.push({ tone: 'bad', title: `${row.name} wins less than its backtest`, text: `${row.winRate}% here, ${Math.round(past!)}% in the backtest. Check its settings, index and entry times.` });
    }
  }
  const allHours = hours.reduce((sum, one) => sum + one.net, 0);
  const weak = [...hours].filter((one) => one.trades >= ENOUGH && one.net < 0 && allHours - one.net > 0).sort((a, b) => a.net - b.net)[0];
  if (weak) {
    list.push({
      tone: 'info', title: `${hourText(weak.hour)} costs you money`,
      text: `${money(weak.net)} over ${weak.trades} trades ${source === 'FOREX' ? 'closed' : 'opened'} then; the other hours made ${money(allHours - weak.net)}. Watch it for some more weeks before you change anything.`,
    });
  }
  const good = judged.filter((row) => row.trades >= MANY && row.net > 0 && (row.profitFactor === null || (row.profitFactor ?? 0) >= 1.2)).sort((a, b) => b.net - a.net)[0];
  if (good) {
    list.push({ tone: 'good', title: `${good.name} is doing well`, text: `${money(good.net)} over ${good.trades} trades.${source === 'PAPER' ? ' Live results are usually lower than paper.' : ''}` });
  }
  if (!judged.length && known.length) {
    const most = [...known].sort((a, b) => b.trades - a.trades)[0];
    list.push({ tone: 'info', title: 'Too early to judge', text: `${most.name} has the most trades: ${most.trades}. From ${ENOUGH} trades a strategy gets advice here. A longer period may already have enough.` });
  }
  return list.slice(0, 4);
}

export type LivePaper = { id: string; name: string; live: AdviceStrategy; paper: AdviceStrategy; text: string; tone: 'bad' | 'good' | 'info' };

/** The same strategy live and on paper. Compared per rupee of premium, because the lots can differ. */
export function livePaper(live: AdviceStrategy[], paper: AdviceStrategy[]): LivePaper[] {
  return live.flatMap((row): LivePaper[] => {
    const other = paper.find((one) => one.id === row.id);
    if (!other) return [];
    const base = { id: row.id, name: row.name, live: row, paper: other };
    if (Math.min(row.trades, other.trades) < ENOUGH) return [{ ...base, tone: 'info', text: 'Too early to compare' }];
    const gap = (row.returnPct ?? 0) - (other.returnPct ?? 0);
    if (Math.abs(gap) < 1) return [{ ...base, tone: 'good', text: 'About the same' }];
    return [{ ...base, tone: gap < 0 ? 'bad' : 'good', text: gap < 0 ? 'Live earns less' : 'Live earns more' }];
  });
}

export const percent = (value?: number | null) => (value === undefined || value === null ? '—' : `${value > 0 ? '+' : value < 0 ? '−' : ''}${Math.abs(value).toFixed(1)}%`);
