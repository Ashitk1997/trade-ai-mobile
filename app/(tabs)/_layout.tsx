import { router, Tabs, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/tabs';
import * as Haptics from 'expo-haptics';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { NotificationsBell } from '@/components/NotificationsBell';
import { useOwnerAccess } from '@/lib/owner-access';
import { SCREEN_FEATURE, usePlanAccess, type PlanFeature } from '@/lib/plan-access';
import { setMarket, useMarket, useMarketMode } from '@/lib/market-choice';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

type TabScreenName = 'dashboard' | 'positions' | 'manual-trade' | 'auto-trade' | 'strategies';

export const unstable_settings = { anchor: 'dashboard' };

type MenuRoute =
  | '/(menu)/accounts'
  | '/(menu)/reports'
  | '/(menu)/chart'
  | '/(menu)/backtest'
  | '/(menu)/plan'
  | '/(menu)/profile'
  | '/(menu)/telegram-auto-trade'
  | '/(menu)/economic-news'
  | '/(menu)/fusion-agent'
  | '/(menu)/notifications'
  | '/(menu)/forex-strategies'
  | '/(menu)/forex-strategy'
  | '/(menu)/forex-strategies-combined'
  | '/(menu)/india-strategies'
  | '/(menu)/india-stocks'
  | '/(menu)/india-auto-trade'
  | '/(menu)/india-positions'
  | '/(menu)/india-fusion'
  | '/(menu)/owner'
  | '/(menu)/owner-customers'
  | '/(menu)/owner-strategies'
  | '/(menu)/owner-plans'
  | '/(menu)/owner-payments'
  | '/(menu)/owner-mrpc';

/** `#rrggbb` with opacity; anything else becomes transparent. */
const tint = (color: string, amount: number) => (/^#[0-9a-f]{6}$/i.test(color)
  ? color + Math.round(Math.min(1, Math.max(0, amount)) * 255).toString(16).padStart(2, '0') : 'transparent');
/** The address a link opens, without the route group: /dashboard, /accounts… */
const linkPath = (link: DrawerLink) => (link.target.kind === 'tab' ? `/${link.target.screen}` : link.target.route.replace('/(menu)', ''));

type DrawerLink = {
  label: string;
  icon: SymbolName;
  subtitle?: string;
  /** Shown to customers only when India auto trade is open. Opens also when locked, so open trades stay visible. */
  india?: boolean;
  /** India Fusion AI: sold with the India plan and add-on; staff always have it. */
  fusion?: boolean;
  target: { kind: 'tab'; screen: TabScreenName } | { kind: 'menu'; route: MenuRoute };
};

/** The floating bottom bar: height of the card and the gap around it. */
const TAB_BAR_HEIGHT = 66;
const TAB_PILL_INSET = 7;

const TAB_ITEMS: Record<TabScreenName, { label: string; icon: SymbolName }> = {
  dashboard: { label: 'Home', icon: { ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' } },
  positions: {
    label: 'Positions',
    icon: { ios: 'list.bullet.rectangle', android: 'format_list_bulleted', web: 'format_list_bulleted' },
  },
  'auto-trade': { label: 'Auto', icon: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' } },
  'manual-trade': { label: 'Multi', icon: { ios: 'arrow.left.arrow.right', android: 'sync_alt', web: 'sync_alt' } },
  strategies: { label: 'Strategy', icon: { ios: 'chart.line.uptrend.xyaxis', android: 'show_chart', web: 'show_chart' } },
};
const isTabScreen = (name: string): name is TabScreenName => name in TAB_ITEMS;

/** Tab bar feel: a tick on switch, a warning buzz on a locked tab. Phones only; never blocks a press. */
const tabHaptic = (kind: 'switch' | 'locked' | 'hold') => {
  if (Platform.OS === 'web') return;
  const done =
    kind === 'switch'
      ? Haptics.selectionAsync()
      : kind === 'locked'
        ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
        : Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  done.catch(() => undefined);
};

/** Shown at the top of the drawer for the owner (super admin) only. */
const ownerSection: { title: string; links: DrawerLink[] } = {
  title: 'Owner',
  links: [
    {
      label: 'Owner dashboard',
      target: { kind: 'menu', route: '/(menu)/owner' },
      icon: { ios: 'building.2', android: 'storefront', web: 'storefront' },
      subtitle: 'Revenue · customers · alerts',
    },
    {
      label: 'Customers',
      target: { kind: 'menu', route: '/(menu)/owner-customers' },
      icon: { ios: 'person.2', android: 'group', web: 'group' },
    },
    {
      label: 'Strategies',
      target: { kind: 'menu', route: '/(menu)/owner-strategies' },
      icon: { ios: 'list.bullet', android: 'checklist', web: 'checklist' },
      subtitle: 'Show or hide for customers',
    },
    {
      label: 'Plans & access',
      target: { kind: 'menu', route: '/(menu)/owner-plans' },
      icon: { ios: 'square.stack.3d.up', android: 'layers', web: 'layers' },
    },
    {
      label: 'UPI payments',
      target: { kind: 'menu', route: '/(menu)/owner-payments' },
      icon: { ios: 'indianrupeesign.circle', android: 'receipt_long', web: 'receipt_long' },
    },
    {
      label: 'MRPC cost',
      target: { kind: 'menu', route: '/(menu)/owner-mrpc' },
      icon: { ios: 'server.rack', android: 'dns', web: 'dns' },
    },
  ],
};

/** Forex links outside the Forex Market section, hidden with an India-only plan. */
const FOREX_ONLY_LINKS = new Set(['Economic news']);

function linkFeature(link: DrawerLink): PlanFeature | undefined {
  return link.target.kind === 'tab' ? SCREEN_FEATURE[link.target.screen] : SCREEN_FEATURE[link.target.route];
}

function openPlanFor(feature: PlanFeature) {
  router.push({ pathname: '/(menu)/plan', params: { feature } });
}

const drawerSections: { title: string; links: DrawerLink[] }[] = [
  {
    title: 'Home',
    links: [
      {
        label: 'Dashboard',
        target: { kind: 'tab', screen: 'dashboard' },
        icon: { ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' },
      },
      {
        label: 'Economic news',
        target: { kind: 'menu', route: '/(menu)/economic-news' },
        icon: { ios: 'newspaper', android: 'newspaper', web: 'newspaper' },
        subtitle: 'USD calendar · risk',
      },
      {
        label: 'Notifications',
        target: { kind: 'menu', route: '/(menu)/notifications' },
        icon: { ios: 'bell', android: 'notifications', web: 'notifications' },
        subtitle: 'Auto-trade · brokers · TG',
      },
    ],
  },
  {
    title: 'Indian Market',
    links: [
      {
        label: 'Index Strategies',
        target: { kind: 'menu', route: '/(menu)/india-strategies' },
        icon: { ios: 'bell.badge', android: 'notifications_active', web: 'notifications_active' },
        subtitle: 'All strategies · alerts',
      },
      {
        label: 'Nifty 500 watch',
        target: { kind: 'menu', route: '/(menu)/india-stocks' },
        icon: { ios: 'eye', android: 'visibility', web: 'visibility' },
        subtitle: 'Ichimoku Cloud · all stocks',
      },
      {
        label: 'Auto trade',
        target: { kind: 'menu', route: '/(menu)/india-auto-trade' },
        icon: { ios: 'indianrupeesign.circle', android: 'currency_rupee', web: 'currency_rupee' },
        subtitle: 'ATM options · paper',
        india: true,
      },
      {
        label: 'Positions',
        target: { kind: 'menu', route: '/(menu)/india-positions' },
        icon: { ios: 'list.bullet.rectangle', android: 'format_list_bulleted', web: 'format_list_bulleted' },
        subtitle: 'Open P&L · close all',
        india: true,
      },
      {
        label: 'India Fusion AI',
        target: { kind: 'menu', route: '/(menu)/india-fusion' },
        icon: { ios: 'brain', android: 'psychology', web: 'psychology' },
        subtitle: 'Candles · OI · news → CE / PE alerts',
        india: true,
        fusion: true,
      },
    ],
  },
  {
    title: 'Forex Market',
    links: [
      {
        label: 'Broker accounts',
        target: { kind: 'menu', route: '/(menu)/accounts' },
        icon: { ios: 'wallet.pass', android: 'account_balance_wallet', web: 'account_balance_wallet' },
        subtitle: 'Connect · MT4/MT5',
      },
      {
        label: 'Open positions',
        target: { kind: 'tab', screen: 'positions' },
        icon: { ios: 'list.bullet.rectangle', android: 'format_list_bulleted', web: 'format_list_bulleted' },
      },
      {
        label: 'Multi-account trade',
        target: { kind: 'tab', screen: 'manual-trade' },
        icon: { ios: 'arrow.left.arrow.right', android: 'sync_alt', web: 'sync_alt' },
      },
      {
        label: 'Forex Auto Trade',
        target: { kind: 'tab', screen: 'auto-trade' },
        icon: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
      },
      {
        label: 'Strategy lab',
        target: { kind: 'tab', screen: 'strategies' },
        icon: { ios: 'chart.line.uptrend.xyaxis', android: 'show_chart', web: 'show_chart' },
      },
      {
        label: 'Forex Strategies',
        target: { kind: 'menu', route: '/(menu)/forex-strategies' },
        icon: { ios: 'chart.bar', android: 'candlestick_chart', web: 'candlestick_chart' },
        subtitle: 'All forex & gold strategies',
      },
      {
        label: 'Telegram auto trade',
        target: { kind: 'menu', route: '/(menu)/telegram-auto-trade' },
        icon: { ios: 'paperplane', android: 'send', web: 'send' },
        subtitle: 'Copy group signals to MT5',
      },
      {
        label: 'Fusion AI Agent',
        target: { kind: 'menu', route: '/(menu)/fusion-agent' },
        icon: { ios: 'sparkles', android: 'auto_awesome', web: 'auto_awesome' },
        subtitle: 'Fusion alerts · push',
      },
      {
        label: 'Chart',
        target: { kind: 'menu', route: '/(menu)/chart' },
        icon: { ios: 'chart.xyaxis.line', android: 'show_chart', web: 'show_chart' },
      },
      {
        label: 'Backtest',
        target: { kind: 'menu', route: '/(menu)/backtest' },
        icon: { ios: 'clock.arrow.circlepath', android: 'history', web: 'history' },
      },
      {
        label: 'Reports',
        target: { kind: 'menu', route: '/(menu)/reports' },
        icon: { ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' },
      },
    ],
  },
  {
    title: 'Account',
    links: [
      {
        label: 'Upgrade plan',
        target: { kind: 'menu', route: '/(menu)/plan' },
        icon: { ios: 'crown', android: 'workspace_premium', web: 'workspace_premium' },
      },
      {
        label: 'Profile & theme',
        target: { kind: 'menu', route: '/(menu)/profile' },
        icon: { ios: 'person.crop.circle', android: 'person', web: 'person' },
      },
    ],
  },
];

/** One tab: the icon lifts and grows when active, and the whole button squeezes on press. */
function TabButton({
  label,
  icon,
  focused,
  locked,
  onPress,
  onLongPress,
}: {
  label: string;
  icon: SymbolName;
  focused: boolean;
  locked: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const { colors } = useAppTheme();
  const focus = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const press = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.spring(focus, { toValue: focused ? 1 : 0, useNativeDriver: true, damping: 12, stiffness: 190, mass: 0.8 }).start();
  }, [focused, focus]);

  const squeeze = (toValue: number) =>
    Animated.spring(press, { toValue, useNativeDriver: true, damping: 14, stiffness: 320, mass: 0.6 }).start();
  const lift = focus.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const grow = focus.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const labelFade = focus.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] });
  const tone = focused ? colors.accent : colors.quiet;

  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={locked ? `${label}, locked` : label}
      onPress={onPress}
      onLongPress={onLongPress}
      onPressIn={() => squeeze(0.86)}
      onPressOut={() => squeeze(1)}
      style={styles.tabButton}
    >
      <Animated.View style={[styles.tabButtonInner, { transform: [{ scale: press }] }]}>
        <Animated.View style={[styles.tabIcon, locked && styles.tabIconLocked, { transform: [{ translateY: lift }, { scale: grow }] }]}>
          <SymbolView name={icon} tintColor={tone} size={22} />
        </Animated.View>
        <Animated.Text
          numberOfLines={1}
          style={[
            styles.tabLabel,
            { color: tone, opacity: labelFade, transform: [{ translateY: lift }] },
            focused && styles.tabLabelActive,
          ]}
        >
          {label}
        </Animated.Text>
        {locked ? (
          <View style={[styles.tabLock, { backgroundColor: colors.panel, borderColor: colors.line }]} pointerEvents="none">
            <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} tintColor={colors.muted} size={9} />
          </View>
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

/** Floating bottom bar: a glowing pill slides under the active tab. */
function PremiumTabBar({
  state,
  emitter,
  navigateToTab,
  bottomInset,
  isLocked,
  isHidden,
}: BottomTabBarProps & {
  bottomInset: number;
  isLocked: (screen: TabScreenName) => boolean;
  isHidden: (screen: TabScreenName) => boolean;
}) {
  const { colors } = useAppTheme();
  const routes = state.routes.filter((route) => isTabScreen(route.name) && !isHidden(route.name));
  const activeKey = state.routes[state.index]?.key;
  const activeIndex = Math.max(0, routes.findIndex((route) => route.key === activeKey));
  const [rowWidth, setRowWidth] = useState(0);
  const itemWidth = routes.length ? rowWidth / routes.length : 0;
  const slide = useRef(new Animated.Value(activeIndex)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const pop = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(slide, { toValue: activeIndex, useNativeDriver: true, damping: 15, stiffness: 170, mass: 0.9 }),
      Animated.sequence([
        Animated.timing(pop, { toValue: 0.82, duration: 90, easing: Easing.out(Easing.quad), useNativeDriver: true }),
        Animated.spring(pop, { toValue: 1, useNativeDriver: true, damping: 9, stiffness: 220 }),
      ]),
    ]).start();
  }, [activeIndex, pop, slide]);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0, duration: 1800, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const translateX = Animated.multiply(slide, itemWidth);
  const haloOpacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0.85] });
  const haloScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.08] });

  return (
    <View style={[styles.tabBarWrap, { paddingBottom: bottomInset + 10, backgroundColor: colors.bg }]}>
      <View
        style={[
          styles.tabBarCard,
          { backgroundColor: colors.panel, borderColor: tint(colors.accent, 0.22), shadowColor: colors.accent },
        ]}
      >
        <View pointerEvents="none" style={[styles.tabBarSheen, { backgroundColor: tint('#ffffff', 0.035) }]} />
        <View pointerEvents="none" style={[styles.tabBarEdge, { backgroundColor: tint(colors.accent, 0.5) }]} />
        <View style={styles.tabRow} onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}>
          {itemWidth > 0 ? (
            <Animated.View pointerEvents="none" style={[styles.tabPillSlot, { width: itemWidth, transform: [{ translateX }] }]}>
              <Animated.View
                style={[
                  styles.tabHalo,
                  { width: itemWidth - 4, backgroundColor: tint(colors.accent, 0.14), opacity: haloOpacity, transform: [{ scale: haloScale }] },
                ]}
              />
              <Animated.View
                style={[
                  styles.tabPill,
                  {
                    width: itemWidth - TAB_PILL_INSET * 2,
                    backgroundColor: colors.accentDim,
                    borderColor: tint(colors.accent, 0.42),
                    transform: [{ scaleX: pop }],
                  },
                ]}
              >
                <View style={[styles.tabPillBar, { backgroundColor: colors.accent, shadowColor: colors.accent }]} />
              </Animated.View>
            </Animated.View>
          ) : null}
          {routes.map((route) => {
            const screen = route.name as TabScreenName;
            const item = TAB_ITEMS[screen];
            const focused = route.key === activeKey;
            return (
              <TabButton
                key={route.key}
                label={item.label}
                icon={item.icon}
                focused={focused}
                locked={isLocked(screen)}
                onPress={() => {
                  const locked = isLocked(screen);
                  if (locked) tabHaptic('locked');
                  else if (!focused) tabHaptic('switch');
                  const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                  if (!focused && !event.defaultPrevented) navigateToTab(route.key);
                }}
                onLongPress={() => {
                  tabHaptic('hold');
                  emitter.emit({ type: 'tabLongPress', target: route.key });
                }}
              />
            );
          })}
        </View>
      </View>
    </View>
  );
}

export default function TabLayout() {
  const { bottom: safeBottom } = useSafeAreaInsets();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [visible, setVisible] = useState(false);
  const slide = useRef(new Animated.Value(-300)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const { user, signOut } = useAuth();
  const { colors } = useAppTheme();
  const access = usePlanAccess();
  const ownerAccess = useOwnerAccess();
  const market = useMarket();
  /** India-only plan: no Multi tab, no Forex menu, no forex news. */
  const indiaOnly = useMarketMode() === 'india';
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const pathname = usePathname();
  const initial = (user?.email ?? '?').trim().charAt(0).toUpperCase() || '?';
  const sections = (user?.role === 'super_admin' ? [ownerSection, ...drawerSections] : drawerSections)
    .filter((section) => !indiaOnly || section.title !== 'Forex Market')
    .map((section) => (indiaOnly ? { ...section, links: section.links.filter((link) => !FOREX_ONLY_LINKS.has(link.label)) } : section));
  /** Tab press guard: a tab outside the plan opens the Plan screen instead (the API enforces too). */
  const lockedTab = (screen: TabScreenName) => {
    // On India the Auto and Strategy tabs show the India screens, which offer their own plan.
    if (market === 'india' && (screen === 'auto-trade' || screen === 'strategies')) return undefined;
    const feature = SCREEN_FEATURE[screen];
    return feature && !access.allows(feature) ? feature : undefined;
  };
  const tabListeners = (screen: TabScreenName) => ({
    tabPress: (e: { preventDefault: () => void }) => {
      const feature = lockedTab(screen);
      if (feature) {
        e.preventDefault();
        openPlanFor(feature);
      }
    },
  });

  useEffect(() => {
    if (drawerOpen) setVisible(true);
    Animated.parallel([
      Animated.timing(slide, { toValue: drawerOpen ? 0 : -300, duration: 230, useNativeDriver: true }),
      Animated.timing(fade, { toValue: drawerOpen ? 1 : 0, duration: 180, useNativeDriver: true }),
    ]).start(({ finished }) => {
      if (finished && !drawerOpen) setVisible(false);
    });
  }, [drawerOpen, fade, slide]);

  const openDrawerLink = useCallback(
    (link: DrawerLink) => {
      setDrawerOpen(false);
      setTimeout(() => {
        const feature = linkFeature(link);
        if (feature && !access.allows(feature)) {
          openPlanFor(feature);
          return;
        }
        if (link.target.kind === 'tab') {
          // The menu's tab links are the Forex screens; the India ones are menu links.
          if (link.target.screen !== 'dashboard' && link.target.screen !== 'manual-trade') setMarket('forex');
          router.navigate(`/(tabs)/${link.target.screen}`);
        } else {
          router.push(link.target.route);
        }
      }, 240);
    },
    [access],
  );

  return (
    <View style={styles.root}>
      <Tabs
        backBehavior="initialRoute"
        safeAreaInsets={{ top: 0, right: 0, bottom: 0, left: 0 }}
        tabBar={(props) => (
          <PremiumTabBar
            {...props}
            bottomInset={safeBottom}
            isLocked={(screen) => Boolean(lockedTab(screen))}
            isHidden={(screen) => indiaOnly && screen === 'manual-trade'}
          />
        )}
        screenOptions={{
          headerStyle: [styles.header, { backgroundColor: colors.bg }],
          headerShadowVisible: false,
          headerTintColor: colors.text,
          headerTitleStyle: [styles.headerTitle, { color: colors.text }],
          headerLeft: () => (
            <Pressable accessibilityLabel="Open navigation menu" onPress={() => setDrawerOpen(true)} style={styles.menuButton}>
              <SymbolView name={{ ios: 'line.3.horizontal', android: 'menu', web: 'menu' }} tintColor={colors.text} size={23} />
            </Pressable>
          ),
          headerRight: () => <NotificationsBell />,
        }}
      >
        <Tabs.Screen
          name="dashboard"
          options={{
            title: 'Home',
          }}
        />
        <Tabs.Screen
          name="positions"
          options={{
            title: 'Positions',
            headerTitle: 'Open positions',
          }}
        />
        <Tabs.Screen
          name="auto-trade"
          listeners={tabListeners('auto-trade')}
          options={{
            title: 'Auto',
          }}
        />
        <Tabs.Screen
          name="manual-trade"
          listeners={tabListeners('manual-trade')}
          options={{
            title: 'Multi',
            headerTitle: 'Multi-account trade',
          }}
        />
        <Tabs.Screen
          name="strategies"
          listeners={tabListeners('strategies')}
          options={{
            title: 'Strategy',
          }}
        />
      </Tabs>

      <Modal visible={visible} transparent animationType="none" onRequestClose={() => setDrawerOpen(false)}>
        <View style={styles.drawerLayer}>
          <Animated.View style={[styles.scrim, { opacity: fade }]}>
            <Pressable style={StyleSheet.absoluteFill} onPress={() => setDrawerOpen(false)} accessibilityLabel="Close navigation menu" />
          </Animated.View>
          <Animated.View style={[styles.drawer, { transform: [{ translateX: slide }], backgroundColor: colors.panel, borderRightColor: colors.line }]}>
            <View style={[styles.drawerHead, { borderBottomColor: colors.line }]}>
              <View pointerEvents="none" style={[styles.drawerGlow, { backgroundColor: tint(colors.accent, 0.12) }]} />
              <Text style={[styles.brand, { color: colors.accent }]}>TRADE NEXUS AI</Text>
              <View style={styles.userRow}>
                <View style={[styles.avatar, { backgroundColor: tint(colors.accent, 0.16), borderColor: tint(colors.accent, 0.5) }]}>
                  <Text style={[styles.avatarText, { color: colors.accent }]}>{initial}</Text>
                </View>
                <View style={styles.userText}>
                  <Text style={[styles.userEmail, { color: colors.text }]} numberOfLines={1}>
                    {user?.email ?? 'Signed in user'}
                  </Text>
                  {user?.role ? (
                    <View style={[styles.roleBadge, { backgroundColor: tint(colors.accent, 0.12) }]}>
                      <Text style={[styles.userRole, { color: colors.accent }]}>{user.role.replace('_', ' ')}</Text>
                    </View>
                  ) : null}
                </View>
              </View>
            </View>
            <ScrollView
              style={styles.drawerScroll}
              contentContainerStyle={styles.drawerScrollContent}
              showsVerticalScrollIndicator
              keyboardShouldPersistTaps="handled"
            >
              {sections.map((section) => (
                <View key={section.title} style={styles.drawerSection}>
                  <Text style={[styles.drawerSectionTitle, { color: colors.quiet }]}>{section.title}</Text>
                  {section.links.filter((item) => (!item.india || isAdmin || access.indiaOpen) && (!item.fusion || ownerAccess.allows('INDIA', 'FUSION_AI'))).map((item) => {
                    const feature = linkFeature(item);
                    const locked = item.fusion ? !isAdmin && access.loaded && !access.paidFeatures.includes('india_fusion')
                      : item.india ? access.indiaLocked : Boolean(feature && !access.allows(feature));
                    const current = pathname === linkPath(item);
                    return (
                    <Pressable
                      key={item.label}
                      accessibilityState={{ selected: current }}
                      style={({ pressed }) => [
                        styles.drawerItem,
                        current && { backgroundColor: tint(colors.accent, 0.1) },
                        pressed && { backgroundColor: colors.accentDim },
                      ]}
                      onPress={() => openDrawerLink(item)}
                    >
                      {current ? <View style={[styles.drawerActiveBar, { backgroundColor: colors.accent }]} /> : null}
                      <View style={[styles.drawerIcon, { backgroundColor: current ? tint(colors.accent, 0.18) : tint(colors.text, 0.05) }]}>
                        <SymbolView name={item.icon} tintColor={current ? colors.accent : colors.muted} size={18} />
                      </View>
                      <View style={styles.drawerItemText}>
                        <Text style={[styles.drawerLabel, { color: locked ? colors.muted : current ? colors.accent : colors.text }]}>{item.label}</Text>
                        {locked ? (
                          <Text style={[styles.drawerSub, { color: colors.muted }]}>{item.india ? 'Not in your plan' : 'Not in your plan · tap to upgrade'}</Text>
                        ) : item.subtitle ? (
                          <Text style={[styles.drawerSub, { color: colors.muted }]}>{item.subtitle}</Text>
                        ) : null}
                      </View>
                      {locked ? (
                        <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} tintColor={colors.quiet} size={15} />
                      ) : null}
                    </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>
            <Pressable
              accessibilityLabel="Sign out"
              style={({ pressed }) => [
                styles.drawerSignOut,
                {
                  borderTopColor: colors.line,
                  backgroundColor: pressed ? tint(colors.danger, 0.18) : tint(colors.danger, 0.06),
                  paddingBottom: 10 + safeBottom,
                },
              ]}
              onPress={() => {
                setDrawerOpen(false);
                setTimeout(() => void signOut(), 240);
              }}
            >
              <SymbolView name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }} tintColor={colors.danger} size={20} />
              <Text style={[styles.drawerSignOutLabel, { color: colors.danger }]}>Sign out</Text>
            </Pressable>
          </Animated.View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  tabBarWrap: { paddingHorizontal: 14, paddingTop: 6 },
  tabBarCard: {
    height: TAB_BAR_HEIGHT,
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'visible',
    elevation: 16,
    shadowOpacity: 0.32,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  tabBarSheen: { position: 'absolute', top: 0, left: 0, right: 0, height: TAB_BAR_HEIGHT / 2, borderTopLeftRadius: 26, borderTopRightRadius: 26 },
  tabBarEdge: { position: 'absolute', top: 0, left: 36, right: 36, height: 1, borderRadius: 1 },
  tabRow: { flex: 1, flexDirection: 'row' },
  tabPillSlot: { position: 'absolute', top: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center' },
  tabHalo: { position: 'absolute', top: 3, bottom: 3, borderRadius: 22 },
  tabPill: { position: 'absolute', top: TAB_PILL_INSET, bottom: TAB_PILL_INSET, borderRadius: 19, borderWidth: 1, alignItems: 'center' },
  tabPillBar: {
    width: 22,
    height: 3,
    borderBottomLeftRadius: 3,
    borderBottomRightRadius: 3,
    shadowOpacity: 0.9,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 1 },
    elevation: 4,
  },
  tabButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabButtonInner: { alignItems: 'center', justifyContent: 'center', paddingTop: 2 },
  tabIcon: { width: 30, height: 28, alignItems: 'center', justifyContent: 'center' },
  tabIconLocked: { opacity: 0.45 },
  tabLabel: { fontSize: 10.5, fontWeight: '600', marginTop: 1, letterSpacing: 0.2 },
  tabLabelActive: { fontWeight: '800' },
  tabLock: { position: 'absolute', right: -6, top: -2, width: 16, height: 16, borderRadius: 8, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  header: {},
  headerTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.2 },
  menuButton: { width: 44, height: 42, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  drawerLayer: { flex: 1, flexDirection: 'row' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.62)' },
  drawer: {
    width: 292,
    maxWidth: '84%',
    height: '100%',
    paddingTop: 58,
    paddingHorizontal: 15,
    borderRightWidth: 1,
    flexDirection: 'column',
  },
  drawerScroll: { flex: 1, minHeight: 0 },
  drawerScrollContent: { paddingBottom: 12 },
  drawerSignOut: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 52,
    marginHorizontal: -15,
    paddingHorizontal: 15,
    paddingBottom: 8,
    borderTopWidth: 1,
  },
  drawerSignOutLabel: { fontSize: 14, fontWeight: '700' },
  drawerHead: { borderBottomWidth: 1, paddingBottom: 18, marginBottom: 10, gap: 14 },
  drawerGlow: { position: 'absolute', width: 220, height: 220, borderRadius: 110, top: -150, right: -90 },
  brand: { fontSize: 11, fontWeight: '800', letterSpacing: 1.6 },
  userRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatar: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  avatarText: { fontSize: 19, fontWeight: '800' },
  userText: { flex: 1, minWidth: 0, gap: 5 },
  roleBadge: { alignSelf: 'flex-start', paddingHorizontal: 8, paddingVertical: 2, borderRadius: 99 },
  userEmail: { fontSize: 14, fontWeight: '700' },
  userRole: { fontSize: 10, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.6 },
  drawerSection: { marginBottom: 8 },
  drawerSectionTitle: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', marginLeft: 10, marginBottom: 4 },
  drawerItem: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 8, borderRadius: 12, marginVertical: 1 },
  drawerIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  drawerActiveBar: { position: 'absolute', left: -15, top: 10, bottom: 10, width: 3, borderTopRightRadius: 3, borderBottomRightRadius: 3 },
  drawerItemText: { flex: 1, gap: 1 },
  drawerLabel: { fontSize: 14, fontWeight: '600' },
  drawerSub: { fontSize: 10 },
});