import { memo, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import type { ThemeColors } from '@/constants/theme';
import { useAppTheme } from '@/context/AppThemeContext';
import { useThemedStyles } from '@/hooks/useThemedStyles';

/** One day or week: its first day (a week begins on Monday), the net result and the number of trades. */
export type PeriodCell = [day: string, net: number, trades: number];
export type ChartRow = { key: string; name: string; market: string; trades: number; winRate: number; pf: number | null; net: number; netText: string; cells?: PeriodCell[] };

/** Profit and loss as chart fills, as in MyResults. */
const UP = '#22b08a';
const DOWN = '#d6513f';
const DAY_MS = 86_400_000;
const FEW = 20;
const HEIGHT = 330;
const INSET = 16;
const LEFT = 30;
const BOTTOM = 22;
const PF_TICKS = [0.25, 0.5, 1, 2, 4, 8];
const LABELS = 5;

const count = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'trade' : 'trades'}`;
const factor = (row: ChartRow) => (row.pf === null ? 'no losses' : row.pf.toFixed(2));
/** `amount` 1 is `top`, 0 is `under`. Both #rrggbb. */
function mix(top: string, under: string, amount: number) {
  const part = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(part(top, i) * amount + part(under, i) * (1 - amount)).toString(16).padStart(2, '0')).join('')}`;
}

type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Every strategy as a circle: right wins more often, up earns more than it loses, larger traded more. The scale is
 * always the same. A touch picks the nearest circle. The website has the same chart (strategy-charts.tsx).
 */
export function StrategyMap({ rows, selected, onSelect, several }: { rows: ChartRow[]; selected: string | null; onSelect: (key: string) => void; several: boolean }) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [width, setWidth] = useState(0);
  const bottom = HEIGHT - BOTTOM;
  const x = (rate: number) => LEFT + INSET + (Math.min(100, Math.max(0, rate)) / 100) * (width - LEFT - 2 * INSET);
  const [low, high] = [Math.log2(PF_TICKS[0]), Math.log2(PF_TICKS[PF_TICKS.length - 1])];
  const y = (pf: number | null) => {
    const value = pf === null ? high : Math.min(high, Math.max(low, Math.log2(Math.max(pf, 0.001))));
    return bottom - INSET - ((value - low) / (high - low)) * (bottom - 2 * INSET);
  };
  const traded = rows.filter((row) => row.trades > 0);
  const most = Math.max(1, ...traded.map((row) => row.trades));
  // Large ones first, so a small circle is never hidden behind a large one.
  const dots = traded.map((row) => ({ row, x: x(row.winRate), y: y(row.pf), r: 5 + Math.sqrt(row.trades / most) * 12 })).sort((a, b) => b.r - a.r);
  const title = (row: ChartRow) => (several ? `${row.name} · ${row.market}` : row.name);

  // Names only where they fit: the chosen one first, then the largest results.
  const placed: Box[] = [
    { x: LEFT, y: 0, w: 110, h: 20 }, { x: LEFT, y: y(1) - 17, w: 76, h: 16 }, { x: width - 110, y: bottom - 20, w: 110, h: 20 },
  ];
  const fixed = placed.length;
  const labels = [...dots]
    .sort((a, b) => Number(b.row.key === selected) - Number(a.row.key === selected) || Math.abs(b.row.net) - Math.abs(a.row.net))
    .flatMap((dot) => {
      if (placed.length - fixed >= LABELS) return [];
      const w = title(dot.row).length * 5.9 + 6;
      const free = [
        { x: dot.x - dot.r - 3 - w, y: dot.y - 7, w, h: 14 }, { x: dot.x + dot.r + 3, y: dot.y - 7, w, h: 14 },
        { x: dot.x - w / 2, y: dot.y - dot.r - 16, w, h: 14 }, { x: dot.x - w / 2, y: dot.y + dot.r + 2, w, h: 14 },
      ].find((spot) => spot.x > LEFT && spot.x + spot.w < width && spot.y > 0 && spot.y + spot.h < bottom
        && !placed.some((other) => hits(spot, other))
        && !dots.some((other) => other !== dot && hits(spot, { x: other.x - other.r, y: other.y - other.r, w: other.r * 2, h: other.r * 2 })));
      if (!free) return [];
      placed.push(free);
      return [{ key: dot.row.key, text: title(dot.row), box: free }];
    });

  const pick = (px: number, py: number) => {
    const near = [...dots].sort((a, b) => Math.hypot(a.x - px, a.y - py) - a.r - (Math.hypot(b.x - px, b.y - py) - b.r))[0];
    if (near && Math.hypot(near.x - px, near.y - py) < near.r + 24) onSelect(near.row.key);
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Strategy map</Text>
      <Text style={styles.muted}>Right: wins more often. Up: earns more than it loses. Larger circle: more trades.</Text>
      <View style={styles.keys}>
        <View style={[styles.key, { backgroundColor: UP }]} /><Text style={styles.small}>Profit</Text>
        <View style={[styles.key, { backgroundColor: DOWN }]} /><Text style={styles.small}>Loss</Text>
        <View style={[styles.key, styles.few, { borderColor: colors.muted }]} /><Text style={styles.small}>Under {FEW} trades</Text>
      </View>
      <Text style={styles.small}>Profit factor</Text>
      <Pressable
        style={styles.plot} pointerEvents="box-only" onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onPress={(event) => pick(event.nativeEvent.locationX, event.nativeEvent.locationY)}
        accessibilityLabel={`Strategy map of ${traded.length} strategies by win rate and profit factor. The table has the same numbers.`}
      >
        {width > 0 ? (
          <>
            <View style={[styles.zone, { top: 0, height: y(1), backgroundColor: mix(UP, colors.bg, 0.07) }]} />
            <View style={[styles.zone, { top: y(1), height: bottom - y(1), backgroundColor: mix(DOWN, colors.bg, 0.08) }]} />
            {PF_TICKS.map((tick) => (
              <View key={tick} style={[styles.tickRow, { top: y(tick) - 7 }]}>
                <Text style={styles.tick}>{tick === 8 ? '8+' : tick}</Text>
                <View style={[styles.grid, tick === 1 && { height: 2, backgroundColor: colors.muted }]} />
              </View>
            ))}
            {[0, 25, 50, 75, 100].map((rate) => (
              <Text key={rate} style={[styles.rate, { left: x(rate) - 20 }]}>{rate}%</Text>
            ))}
            <Text style={[styles.zoneText, { left: LEFT + 6, top: 4 }]}>Wins less, earns</Text>
            <Text style={[styles.zoneText, { left: LEFT + 6, top: y(1) - 16 }]}>Break-even</Text>
            <Text style={[styles.zoneText, { right: 6, top: bottom - 18 }]}>Wins often, loses</Text>
            {dots.map(({ row, x: cx, y: cy, r }) => {
              const tone = row.net > 0 ? UP : row.net < 0 ? DOWN : colors.muted;
              const small = row.trades < FEW;
              const on = selected === row.key;
              return (
                <View
                  key={row.key}
                  style={{
                    position: 'absolute', left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: r, borderWidth: small || on ? 2 : 1.5,
                    borderStyle: small && !on ? 'dashed' : 'solid', borderColor: on ? colors.text : small ? tone : colors.bg,
                    backgroundColor: small ? colors.bg : mix(tone, colors.bg, 0.85), opacity: selected && !on ? 0.45 : 1,
                  }}
                />
              );
            })}
            {labels.map((label) => (
              <Text key={label.key} numberOfLines={1} style={[styles.dotName, { left: label.box.x, top: label.box.y, width: label.box.w }]}>{label.text}</Text>
            ))}
            {!traded.length ? <Text style={styles.empty}>No backtest trades on these dates.</Text> : null}
          </>
        ) : null}
      </Pressable>
      <Text style={[styles.small, styles.right]}>Win rate</Text>
    </View>
  );
}

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const short = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;
const amountText = (net: number, unit: string) => `${net > 0 ? '+' : net < 0 ? '−' : ''}${Math.abs(net).toLocaleString('en-IN', { maximumFractionDigits: 1 })} ${unit}`;

/** The first day of every day or week of the dates. Saturday and Sunday only when something traded on them. */
function columnsOf(rows: ChartRow[], from: string, to: string, cell: 'DAY' | 'WEEK') {
  const step = (cell === 'WEEK' ? 7 : 1) * DAY_MS;
  // Weeks begin on Monday, as in the API.
  const first = dayMs(from) - (cell === 'WEEK' ? ((new Date(dayMs(from)).getUTCDay() + 6) % 7) * DAY_MS : 0);
  const used = new Set(rows.flatMap((row) => (row.cells ?? []).map(([day]) => day)));
  const list: string[] = [];
  for (let at = first; at <= dayMs(to); at += step) if (cell === 'WEEK' || used.has(iso(at)) || new Date(at).getUTCDay() % 6 !== 0) list.push(iso(at));
  return list;
}
const GAP = 3;
const ROW = 28;

/** One line for each strategy, one box for each day or week: green made money, red lost it, stronger is more. `rows`: best first. */
export function StrategyHeatmap({ rows, from, to, cell, unit, selected, onSelect, several }: {
  rows: ChartRow[]; from: string; to: string; cell: 'DAY' | 'WEEK'; unit: string; selected: string | null; onSelect: (key: string) => void; several: boolean;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors } = useAppTheme();
  const [read, setRead] = useState<{ name: string; cell: PeriodCell } | null>(null);
  const [room, setRoom] = useState(0);
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const columns = useMemo(() => columnsOf(rows, from, to, cell), [rows, from, to, cell]);
  const strong = useMemo(() => {
    const sizes = rows.flatMap((row) => (row.cells ?? []).map(([, net]) => Math.abs(net))).sort((a, b) => a - b);
    return sizes[Math.floor(sizes.length * 0.9)] || 1;
  }, [rows]);
  const size = Math.max(16, Math.min(44, Math.floor(room / Math.max(1, columns.length)) - GAP));
  const every = Math.max(1, Math.ceil(52 / (size + GAP)));
  const amount = (net: number) => amountText(net, unit);
  const label = cell === 'WEEK' ? 'week' : 'day';

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{cell === 'WEEK' ? 'Week by week' : 'Day by day'}</Text>
      <Text style={styles.muted}>Best result first. Many green boxes: works steadily. One strong green box: one lucky {label}.</Text>
      <Text style={styles.read} numberOfLines={2}>
        {read ? <>{read.name} · {cell === 'WEEK' ? 'week of ' : ''}{short(read.cell[0])}{'\n'}<Text style={styles.strong}>{amount(read.cell[1])}</Text> · {count(read.cell[2])}</> : `Touch a box to read that ${label}.\nSlide sideways for older ${label}s.`}
      </Text>
      <View style={styles.heat}>
        <View style={styles.names}>
          <View style={styles.dates} />
          {rows.map((row) => (
            <Pressable key={row.key} accessibilityRole="button" accessibilityState={{ selected: selected === row.key }} onPress={() => onSelect(row.key)} style={[styles.nameBox, selected === row.key && { backgroundColor: colors.accentDim }]}>
              <Text style={styles.name} numberOfLines={several ? 1 : 2}>{row.name}</Text>
              {several ? <Text style={styles.market}>{row.market}</Text> : null}
            </Pressable>
          ))}
        </View>
        <ScrollView
          ref={scroller} horizontal showsHorizontalScrollIndicator={false} style={styles.scroll}
          onLayout={(event) => setRoom(event.nativeEvent.layout.width)} onContentSizeChange={() => scroller.current?.scrollToEnd({ animated: false })}
        >
          <View>
            <View style={styles.dates}>
              {columns.map((day, i) => ((columns.length - 1 - i) % every === 0 && i * (size + GAP) + size >= 40
                ? <Text key={day} style={[styles.date, { left: i * (size + GAP) + size - 60 }]}>{short(day)}</Text> : null))}
            </View>
            {rows.map((row) => {
              const known = new Map((row.cells ?? []).map((one) => [one[0], one]));
              return (
                <Pressable
                  key={row.key} style={styles.line} pointerEvents="box-only" accessibilityLabel={`${row.name}: ${row.netText}`}
                  onPress={(event) => {
                    const one = known.get(columns[Math.floor(event.nativeEvent.locationX / (size + GAP))] ?? '');
                    setRead(one ? { name: several ? `${row.name} · ${row.market}` : row.name, cell: one } : null);
                  }}
                >
                  {columns.map((day) => {
                    const one = known.get(day);
                    const on = read && one === read.cell;
                    return (
                      <View
                        key={day}
                        style={[styles.box, { width: size, backgroundColor: !one ? mix(colors.line, colors.bg, 0.45) : one[1] === 0 ? colors.muted
                          : mix(one[1] > 0 ? UP : DOWN, colors.bg, 0.3 + Math.min(1, Math.abs(one[1]) / strong) * 0.7) }, on && { borderWidth: 2, borderColor: colors.text }]}
                      />
                    );
                  })}
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
        <View style={styles.ends}>
          <View style={styles.dates}><Text style={styles.small}>Won</Text></View>
          {rows.map((row) => (
            <View key={row.key} style={styles.endBox}><Text style={styles.small}>{(row.cells ?? []).filter(([, net]) => net > 0).length}/{(row.cells ?? []).length}</Text></View>
          ))}
        </View>
      </View>
      <Text style={styles.small}>Won: {label}s in profit out of the {label}s it traded.</Text>
    </View>
  );
}

const LANES = 5;
const RACE_MS = 5_000;
const RACE_HEIGHT = 240;
const RACE_LEFT = 40;
const LINE = 40;
/** One colour for each line, as on the website; both sets are checked for colour-blind readers. */
const SERIES = { dark: ['#338ced', '#e76624', '#00a888', '#d28e05', '#e24d8b'], light: ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac'] };

/** Round axis values that include zero. */
function ticks(min: number, max: number) {
  const rough = (max - min || 1) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
  const list: number[] = [];
  for (let n = Math.floor(min / step); n <= Math.ceil(max / step); n += 1) list.push(n * step);
  return list;
}
const compact = (value: number) => {
  const abs = Math.abs(value);
  return `${value < 0 ? '−' : ''}${abs >= 100_000 ? `${+(abs / 100_000).toFixed(1)}L` : abs >= 1_000 ? `${+(abs / 1_000).toFixed(1)}k` : +abs.toFixed(1)}`;
};

/** The lines as turned thin boxes (the app has no SVG library). Drawn once; Play only uncovers them. */
const Lines = memo(function Lines({ lines }: { lines: Array<{ key: string; color: string; points: Array<[number, number]> }> }) {
  return lines.flatMap((line) => line.points.slice(1).map(([x2, y2], i) => {
    const [x1, y1] = line.points[i];
    const length = Math.hypot(x2 - x1, y2 - y1) + 1;
    return (
      <View
        key={`${line.key}-${i}`}
        style={{
          position: 'absolute', left: (x1 + x2) / 2 - length / 2, top: (y1 + y2) / 2 - 1, width: length, height: 2, borderRadius: 1, backgroundColor: line.color,
          transform: [{ rotate: `${Math.atan2(y2 - y1, x2 - x1)}rad` }],
        }}
      />
    );
  }));
});

/**
 * The running total of up to five strategies, one colour each. A strategy keeps its colour when the dates change.
 * `rows`: best result first. Play uncovers the lines day by day; the order below follows.
 */
export function StrategyRace({ rows, from, to, cell, unit, several, note }: {
  rows: ChartRow[]; from: string; to: string; cell: 'DAY' | 'WEEK'; unit: string; several: boolean; note?: string;
}) {
  const styles = useThemedStyles(createStyles);
  const { colors, appearance } = useAppTheme();
  const series = SERIES[appearance];
  const [width, setWidth] = useState(0);
  /** One place for each colour. */
  const [lanes, setLanes] = useState<Array<string | null>>(() => rows.slice(0, LANES).map((row) => row.key));
  const [own, setOwn] = useState(false);
  /** How far the lines are drawn, in columns; null: to the end. */
  const [head, setHead] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [touched, setTouched] = useState<number | null>(null);

  const best = rows.slice(0, LANES).map((row) => row.key).join('|');
  useEffect(() => {
    if (own) return;
    const wanted = best ? best.split('|') : [];
    setLanes((now) => {
      const kept = Array.from({ length: LANES }, (_, i) => (now[i] && wanted.includes(now[i]!) ? now[i]! : null));
      for (const key of wanted) if (!kept.includes(key)) kept[kept.indexOf(null)] = key;
      return kept;
    });
  }, [best, own]);

  const columns = useMemo(() => columnsOf(rows, from, to, cell), [rows, from, to, cell]);
  const end = columns.length;
  useEffect(() => { setHead(null); setPlaying(false); setTouched(null); }, [from, to, end]);
  useEffect(() => {
    if (!playing) return undefined;
    let frame = 0;
    let start: number | undefined;
    const first = head === null || head >= end ? 0 : head;
    const run = (now: number) => {
      start ??= now;
      const at = first + ((now - start) / RACE_MS) * end;
      if (at >= end) { setHead(null); setPlaying(false); return; }
      setHead(at);
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
    // The start is read once, when Play is pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, end]);

  const lines = useMemo(() => lanes.flatMap((key, lane) => {
    const row = rows.find((one) => one.key === key);
    if (!row) return [];
    const known = new Map((row.cells ?? []).map(([day, net]) => [day, net]));
    let total = 0;
    return [{ row, lane, totals: [0, ...columns.map((day) => { total += known.get(day) ?? 0; return total; })] }];
  }), [lanes, rows, columns]);
  const values = lines.flatMap((line) => line.totals);
  const axis = ticks(Math.min(0, ...values), Math.max(0, ...values));
  const [low, high] = [axis[0], axis[axis.length - 1]];
  const [right, top, bottom] = [width - 8, 8, RACE_HEIGHT - 22];
  const x = (i: number) => RACE_LEFT + (i / Math.max(1, end)) * (right - RACE_LEFT);
  const y = (value: number) => bottom - ((value - low) / (high - low || 1)) * (bottom - top);
  // Same scale as x and y; kept apart so that Play does not draw the lines again.
  const drawing = useMemo(() => lines.map((line) => ({
    key: line.row.key, color: series[line.lane],
    points: line.totals.map((value, i): [number, number] => [
      RACE_LEFT + (i / Math.max(1, end)) * (right - RACE_LEFT), bottom - ((value - low) / (high - low || 1)) * (bottom - top),
    ]),
  })), [lines, series, end, right, bottom, top, low, high]);

  const drawn = head ?? end;
  const reading = touched ?? drawn;
  const valueAt = (totals: number[], at: number) => {
    const i = Math.min(end, Math.floor(at));
    return i >= end ? totals[end] : totals[i] + (totals[i + 1] - totals[i]) * (at - i);
  };
  const order = [...lines].sort((a, b) => valueAt(b.totals, reading) - valueAt(a.totals, reading) || a.lane - b.lane);
  const title = (row: ChartRow) => (several ? `${row.name} · ${row.market}` : row.name);
  const free = rows.filter((row) => !lines.some((line) => line.row.key === row.key));
  const full = lines.length >= LANES;
  const step = Math.ceil(reading);
  const every = Math.max(1, Math.ceil(end / 4));
  const touch = (px: number) => { if (!playing && width) setTouched(Math.max(0, Math.min(Math.floor(drawn), Math.round(((px - RACE_LEFT) / (right - RACE_LEFT)) * end)))); };
  const add = (key: string) => {
    const next = Array.from({ length: LANES }, (_, i) => (lines.some((line) => line.lane === i) ? lanes[i] : null));
    if (!next.includes(null)) return;
    next[next.indexOf(null)] = key;
    setOwn(true);
    setLanes(next);
  };
  const remove = (key: string) => { setOwn(true); setLanes(lanes.map((one) => (one === key ? null : one))); };

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <Text style={styles.title}>Strategy race</Text>
        <Pressable
          accessibilityRole="button" disabled={!lines.length} style={styles.play}
          onPress={() => { setTouched(null); setPlaying(!playing); }}
        >
          <Text style={styles.playText}>{playing ? 'Pause' : 'Play'}</Text>
        </Pressable>
      </View>
      <Text style={styles.muted}>Total {unit} since the first day. The best {LANES} at first; choose any {LANES}.{note ? ` ${note}` : ''}</Text>
      <View
        style={styles.race} pointerEvents="box-only" onLayout={(event) => setWidth(event.nativeEvent.layout.width)} accessible
        accessibilityLabel={`Running totals: ${order.map((line) => `${title(line.row)} ${amountText(line.totals[end], unit)}`).join(', ')}`}
        onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => touch(event.nativeEvent.locationX)} onResponderMove={(event) => touch(event.nativeEvent.locationX)}
      >
        {width > 0 ? (
          <>
            {axis.map((value) => (
              <View key={value} style={[styles.tickRow, { top: y(value) - 7 }]}>
                <Text style={[styles.tick, { width: RACE_LEFT - 6 }]}>{compact(value)}</Text>
                <View style={[styles.grid, value === 0 && { backgroundColor: colors.quiet }]} />
              </View>
            ))}
            {columns.map((day, i) => ((end - 1 - i) % every === 0 && x(i + 1) > RACE_LEFT + 20
              ? <Text key={day} style={[styles.raceDate, { left: Math.min(x(i + 1) - 30, width - 60), textAlign: i === end - 1 ? 'right' : 'center' }]}>{short(day)}</Text> : null))}
            <View style={[styles.cover, { width: x(drawn) }]}><Lines lines={drawing} /></View>
            {touched !== null ? <View style={[styles.cross, { left: x(touched), top, height: bottom - top }]} /> : null}
            {lines.map((line) => (
              <View key={line.row.key} style={[styles.raceDot, { left: x(reading) - 5, top: y(valueAt(line.totals, reading)) - 5, backgroundColor: series[line.lane] }]} />
            ))}
          </>
        ) : null}
      </View>
      <Text style={styles.small}>{step <= 0 ? 'Start' : `${cell === 'WEEK' ? 'Week of ' : ''}${short(columns[Math.min(end, step) - 1] ?? from)}`}</Text>
      <View style={{ height: LANES * LINE }}>
        {lines.map((line) => (
          <View key={line.row.key} style={[styles.runner, { top: order.indexOf(line) * LINE }]}>
            <View style={[styles.lane, { backgroundColor: series[line.lane] }]} />
            <Text style={[styles.muted, styles.runnerName]} numberOfLines={2}>{title(line.row)}</Text>
            <Text style={styles.amount}>{amountText(valueAt(line.totals, reading), unit)}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${title(line.row)} from the race`} hitSlop={6} style={styles.remove} onPress={() => remove(line.row.key)}>
              <Text style={styles.muted}>✕</Text>
            </Pressable>
          </View>
        ))}
      </View>
      {free.length ? (
        <>
          <Text style={styles.small}>{full ? 'Remove one with ✕ to add another.' : 'Touch a strategy to add it.'}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.adds}>
            {free.map((row) => (
              <Pressable key={row.key} accessibilityRole="button" accessibilityState={{ disabled: full }} disabled={full} style={[styles.add, full && { opacity: 0.5 }]} onPress={() => add(row.key)}>
                <Text style={styles.small}>+ {title(row)}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </>
      ) : null}
    </View>
  );
}

export type VersusRow = { key: string; name: string; backtest: { winRate: number; trades: number }; mine: { winRate: number; trades: number } };

/** Win rate in the backtest and in the user's own closed trades of the same dates. A long line: the two differ. */
export function BacktestVersus({ rows }: { rows: VersusRow[] }) {
  const styles = useThemedStyles(createStyles);
  const { colors, appearance } = useAppTheme();
  const blue = SERIES[appearance][0];
  const list = [...rows].sort((a, b) => b.mine.trades - a.mine.trades || a.name.localeCompare(b.name));
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Backtest against your trades</Text>
      <Text style={styles.muted}>Win rate on the same dates. The longer the line, the more your trades differ.</Text>
      {list.length ? (
        <>
          <View style={styles.keys}>
            <View style={[styles.key, { borderWidth: 2, borderColor: colors.text }]} /><Text style={styles.small}>Backtest</Text>
            <View style={[styles.key, { backgroundColor: blue }]} /><Text style={styles.small}>Your trades</Text>
          </View>
          {list.map((row) => {
            const [a, b] = [Math.min(100, row.backtest.winRate), Math.min(100, row.mine.winRate)];
            const gap = Math.round(b - a);
            return (
              <View key={row.key} style={styles.versus} accessible accessibilityLabel={`${row.name}: backtest ${a.toFixed(1)}% of ${count(row.backtest.trades)}, yours ${b}% of ${count(row.mine.trades)}`}>
                <View style={styles.head}>
                  <Text style={[styles.name, styles.runnerName]} numberOfLines={1}>{row.name}</Text>
                  <Text style={styles.amount}>{a.toFixed(0)}% → {b.toFixed(0)}%</Text>
                </View>
                <View style={styles.track}>
                  <View style={[styles.trackLine, { left: 0, right: 0, height: 1, backgroundColor: colors.line }]} />
                  <View style={[styles.trackLine, { left: `${Math.min(a, b)}%`, width: `${Math.abs(b - a)}%`, height: 2, backgroundColor: colors.muted }]} />
                  <View style={[styles.point, { left: `${a}%`, backgroundColor: colors.bg, borderColor: colors.text }]} />
                  <View style={[styles.point, { left: `${b}%`, backgroundColor: blue, borderColor: colors.bg }]} />
                </View>
                <Text style={styles.small}>
                  {row.mine.trades < FEW ? `Too early: ${row.mine.trades} of ${FEW} trades` : `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${Math.abs(gap)} points · your ${count(row.mine.trades)}`}
                </Text>
              </View>
            );
          })}
        </>
      ) : <Text style={styles.muted}>No strategy has both a closed auto trade of yours and a backtest trade on these dates. Pick a longer period.</Text>}
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    card: { gap: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.bg },
    title: { color: colors.text, fontSize: 14, fontWeight: '700' },
    muted: { color: colors.muted, fontSize: 12, lineHeight: 17 },
    small: { color: colors.muted, fontSize: 11 },
    right: { textAlign: 'right' },
    keys: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    key: { width: 10, height: 10, borderRadius: 5 },
    few: { borderWidth: 1.5, borderStyle: 'dashed' },
    plot: { height: HEIGHT },
    zone: { position: 'absolute', left: LEFT, right: 0 },
    tickRow: { position: 'absolute', left: 0, right: 0, height: 14, flexDirection: 'row', alignItems: 'center', gap: 6 },
    tick: { width: LEFT - 6, color: colors.muted, fontSize: 10, lineHeight: 14, textAlign: 'right' },
    grid: { flex: 1, height: 1, backgroundColor: colors.line },
    rate: { position: 'absolute', bottom: 0, width: 40, color: colors.muted, fontSize: 10, textAlign: 'center' },
    zoneText: { position: 'absolute', color: colors.muted, fontSize: 10 },
    dotName: { position: 'absolute', color: colors.text, fontSize: 10, lineHeight: 14, fontWeight: '600', textAlign: 'center' },
    empty: { position: 'absolute', left: LEFT, right: 0, top: HEIGHT / 3, color: colors.muted, fontSize: 12, textAlign: 'center' },
    read: { minHeight: 36, color: colors.muted, fontSize: 12, lineHeight: 18 },
    strong: { color: colors.text, fontWeight: '800' },
    heat: { flexDirection: 'row', gap: 6 },
    names: { width: 116, gap: GAP },
    dates: { height: 16 },
    date: { position: 'absolute', width: 60, color: colors.muted, fontSize: 10, textAlign: 'right' },
    nameBox: { height: ROW, justifyContent: 'center', paddingHorizontal: 4, borderRadius: 6 },
    name: { color: colors.text, fontSize: 11, lineHeight: 13, fontWeight: '600' },
    market: { color: colors.muted, fontSize: 9, lineHeight: 11 },
    scroll: { flex: 1 },
    line: { flexDirection: 'row', gap: GAP, height: ROW, marginTop: GAP },
    box: { height: ROW, borderRadius: 4 },
    ends: { gap: GAP },
    head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    play: { minWidth: 72, minHeight: 34, alignItems: 'center', justifyContent: 'center', borderRadius: 99, borderWidth: 1, borderColor: colors.accent, backgroundColor: colors.accentDim },
    playText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
    race: { height: RACE_HEIGHT },
    cover: { position: 'absolute', left: 0, top: 0, bottom: 0, overflow: 'hidden' },
    cross: { position: 'absolute', width: 1, backgroundColor: colors.muted },
    raceDot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, borderWidth: 1.5, borderColor: colors.bg },
    raceDate: { position: 'absolute', bottom: 0, width: 60, color: colors.muted, fontSize: 10 },
    runner: { position: 'absolute', left: 0, right: 0, height: LINE, flexDirection: 'row', alignItems: 'center', gap: 8 },
    runnerName: { flex: 1 },
    lane: { width: 14, height: 4, borderRadius: 2 },
    amount: { color: colors.text, fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
    remove: { width: 30, height: 30, alignItems: 'center', justifyContent: 'center' },
    adds: { flexDirection: 'row', gap: 6 },
    add: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 99, borderWidth: 1, borderColor: colors.line },
    versus: { gap: 4, paddingTop: 8 },
    track: { height: 18, marginHorizontal: 7, justifyContent: 'center' },
    trackLine: { position: 'absolute' },
    point: { position: 'absolute', width: 14, height: 14, marginLeft: -7, borderRadius: 7, borderWidth: 2 },
    endBox: { height: ROW, justifyContent: 'center' },
  });
}
