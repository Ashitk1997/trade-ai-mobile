import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { IndiaBacktest } from '@/components/IndiaBacktest';
import { alpha, Badge, HeroCard, Kicker, SectionTitle } from '@/components/IndiaUi';
import { Card, PrimaryButton } from '@/components/ui';
import type { ThemeColors } from '@/constants/theme';
import { useThemedStyles } from '@/hooks/useThemedStyles';
import type { IndiaOffer, IndiaOverview } from '@/lib/india-auto-trade';

const STEPS = [
  ['Connect Dhan', 'Paste your Dhan access token. The free Dhan plan is enough; live prices come from our feed.'],
  ['Pick strategies', 'Choose a strategy, index, timeframe and lots. Add an optional trailing stop loss.'],
  ['The engine trades', 'When the index reaches the entry, the ATM option is bought. SL, target and the 3:15 exit are handled for you.'],
] as const;

const FEATURES = [
  ['Paper trading first', 'No real orders are placed. See the results before you risk money.'],
  ['Optional trailing SL', 'Lock in profit as the index moves your way, per strategy.'],
  ['Same rules in backtest', 'The backtest uses exactly the rules of live trading.'],
  ['Closed by 3:15 PM', 'No position is carried overnight.'],
  ['Alerts', 'A phone notification for every entry and exit, with the result.'],
] as const;

const openPlans = () => router.push({ pathname: '/(menu)/plan', params: { feature: 'india_auto_trade' } });

/** For users without the plan who never used India auto trade: what it is, the plans and the free backtest. */
export function IndiaPreview({ data, token }: { data: IndiaOverview; token: string }) {
  const styles = useThemedStyles(createStyles);
  const { offer } = data;
  const offers = [offer?.addon, offer?.plan].filter((one): one is IndiaOffer => Boolean(one));
  // A running forex plan makes the add-on the right choice; without one, the India plan.
  const recommended = offer?.hasPaidPlan ? offer.addon?.id : offer?.plan?.id ?? offer?.addon?.id;

  return (
    <>
      <HeroCard>
        <Kicker>New · India index options</Kicker>
        <Text style={styles.heroTitle}>Auto trade NIFTY, BANKNIFTY and SENSEX options</Text>
        <Text style={styles.heroText}>
          Tested strategies find the setup on the index chart. The engine buys the at-the-money option of the nearest expiry, manages
          the stop loss and target, and closes everything by 3:15 PM.
        </Text>
        <View style={styles.facts}>
          <Fact value={String(data.options.strategies.length)} label="strategies" />
          <Fact value={String(data.options.underlyings.length)} label="indices" />
          <Fact value="1 yr" label="free backtest" />
        </View>
        <PrimaryButton label="See plans" onPress={openPlans} />
      </HeroCard>

      <SectionTitle title="How it works" />
      {STEPS.map(([title, text], i) => (
        <View key={title} style={styles.step}>
          <View style={styles.stepNo}><Text style={styles.stepNoText}>{i + 1}</Text></View>
          <View style={styles.flex}>
            <Text style={styles.cardTitle}>{title}</Text>
            <Text style={styles.text}>{text}</Text>
          </View>
        </View>
      ))}

      <SectionTitle title="Strategies included" count={data.options.strategies.length} />
      {data.options.strategies.map((s) => (
        <Card key={s.id}>
          <View style={styles.row}>
            <Text style={styles.cardTitle}>{s.name}</Text>
            <Badge
              label={s.side === 'BUY' ? 'CE' : s.side === 'SELL' ? 'PE' : 'CE + PE'}
              tone={s.side === 'BUY' ? 'good' : s.side === 'SELL' ? 'bad' : 'warn'}
            />
          </View>
          {s.summary ? <Text style={styles.text}>{s.summary}</Text> : null}
          <Text style={styles.muted}>
            {(s.timeframes ?? data.options.timeframes).map((t) => `${t}m`).join(' · ')}
            {s.expiryDayOnly?.length ? ` · ${s.expiryDayOnly.join(', ')}: expiry day only` : ''}
          </Text>
        </Card>
      ))}

      <SectionTitle title="Built for safety and control" />
      <Card>
        {FEATURES.map(([title, text]) => (
          <View key={title} style={styles.feature}>
            <Text style={styles.check}>✓</Text>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>{title}</Text>
              <Text style={styles.muted}>{text}</Text>
            </View>
          </View>
        ))}
      </Card>

      <SectionTitle title="Plans" />
      {offers.length === 0 ? (
        <Card>
          <Text style={styles.cardTitle}>Plans open soon</Text>
          <Text style={styles.text}>India auto trade is not on sale yet. Run a free backtest below to see how the strategies did.</Text>
        </Card>
      ) : offers.map((one) => {
        const best = one.id === recommended;
        const addon = one.id === offer?.addon?.id;
        return (
          <View key={one.id} style={[styles.plan, best && styles.planBest]}>
            {best ? <Badge label="Recommended for you" tone="good" /> : null}
            <Text style={styles.planName}>{one.name}</Text>
            <Text style={styles.muted}>{addon ? 'On top of your forex plan' : 'India only, no forex'}</Text>
            <Text style={styles.price}>₹{one.priceMonthlyInr.toLocaleString('en-IN')}<Text style={styles.muted}> / month</Text></Text>
            {one.features.map((f) => <Text key={f} style={styles.text}>✓  {f}</Text>)}
            <PrimaryButton label={`Buy ${addon ? 'add-on' : 'plan'}`} variant={best ? 'mint' : 'ghost'} onPress={openPlans} />
          </View>
        );
      })}

      <SectionTitle title="Free backtest" />
      <IndiaBacktest data={data} token={token} />

      <Text style={styles.disclaimer}>
        Paper trading only: no real orders are placed. Backtest results use past prices and do not promise future profit. Options trading
        carries risk.
      </Text>
    </>
  );
}

function Fact({ value, label }: { value: string; label: string }) {
  const styles = useThemedStyles(createStyles);
  return (
    <View style={styles.fact}>
      <Text style={styles.factValue}>{value}</Text>
      <Text style={styles.muted}>{label}</Text>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    flex: { flex: 1, gap: 3 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    heroTitle: { color: colors.text, fontSize: 24, fontWeight: '800', lineHeight: 30 },
    heroText: { color: colors.muted, fontSize: 13, lineHeight: 20 },
    facts: { flexDirection: 'row', gap: 10, paddingVertical: 10, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.line },
    fact: { flex: 1, gap: 2 },
    factValue: { color: colors.text, fontSize: 18, fontWeight: '700' },
    cardTitle: { color: colors.text, fontSize: 14, fontWeight: '700', flexShrink: 1 },
    text: { color: colors.muted, fontSize: 13, lineHeight: 19 },
    muted: { color: colors.quiet, fontSize: 12, lineHeight: 17 },
    step: {
      flexDirection: 'row', gap: 12, padding: 14, borderRadius: 12, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel,
    },
    stepNo: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentDim },
    stepNoText: { color: colors.accent, fontWeight: '800' },
    feature: { flexDirection: 'row', gap: 10 },
    check: { color: colors.accent, fontSize: 15, fontWeight: '800', marginTop: 1 },
    plan: { gap: 8, padding: 18, borderRadius: 16, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.panel },
    planBest: { borderColor: colors.accent, backgroundColor: alpha(colors.accent, 0.06) },
    planName: { color: colors.text, fontSize: 17, fontWeight: '700' },
    price: { color: colors.text, fontSize: 28, fontWeight: '800', marginVertical: 4 },
    disclaimer: { color: colors.quiet, fontSize: 11, textAlign: 'center', lineHeight: 16 },
  });
}
