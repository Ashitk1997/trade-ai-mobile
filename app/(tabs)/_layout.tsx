import { router, Tabs, usePathname } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Modal, Pressable, ScrollView, StyleSheet, Text, View, type ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/context/AuthContext';
import { useAppTheme } from '@/context/AppThemeContext';
import { NotificationsBell } from '@/components/NotificationsBell';
import { SCREEN_FEATURE, usePlanAccess, type PlanFeature } from '@/lib/plan-access';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

type TabScreenName = 'dashboard' | 'positions' | 'manual-trade' | 'auto-trade' | 'strategies';

export const unstable_settings = { initialRouteName: 'dashboard' };

type MenuRoute =
  | '/(menu)/accounts'
  | '/(menu)/reports'
  | '/(menu)/chart'
  | '/(menu)/backtest'
  | '/(menu)/plan'
  | '/(menu)/profile'
  | '/(menu)/telegram-signals'
  | '/(menu)/economic-news'
  | '/(menu)/fusion-agent'
  | '/(menu)/notifications'
  | '/(menu)/candlestick-strategies'
  | '/(menu)/candlestick-strategy'
  | '/(menu)/candlestick-strategies-combined'
  | '/(menu)/india-strategies'
  | '/(menu)/india-auto-trade'
  | '/(menu)/owner'
  | '/(menu)/owner-customers'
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
  target: { kind: 'tab'; screen: TabScreenName } | { kind: 'menu'; route: MenuRoute };
};

const TAB_BAR_CONTENT_HEIGHT = 62;
const TAB_BAR_PADDING_TOP = 8;
const TAB_BAR_PADDING_BOTTOM = 10;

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

function linkFeature(link: DrawerLink): PlanFeature | undefined {
  return link.target.kind === 'tab' ? SCREEN_FEATURE[link.target.screen] : SCREEN_FEATURE[link.target.route];
}

function openPlanFor(feature: PlanFeature) {
  router.push({ pathname: '/(menu)/plan', params: { feature } });
}

const drawerSections: { title: string; links: DrawerLink[] }[] = [
  {
    title: 'Trade',
    links: [
      {
        label: 'Dashboard',
        target: { kind: 'tab', screen: 'dashboard' },
        icon: { ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' },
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
        label: 'Auto trade',
        target: { kind: 'tab', screen: 'auto-trade' },
        icon: { ios: 'bolt.fill', android: 'bolt', web: 'bolt' },
      },
      {
        label: 'Strategy lab',
        target: { kind: 'tab', screen: 'strategies' },
        icon: { ios: 'chart.line.uptrend.xyaxis', android: 'show_chart', web: 'show_chart' },
      },
      {
        label: 'Candlestick strategies',
        target: { kind: 'menu', route: '/(menu)/candlestick-strategies' },
        icon: { ios: 'chart.bar', android: 'candlestick_chart', web: 'candlestick_chart' },
        subtitle: '6 pattern engines',
      },
      {
        label: 'India Index Strategies',
        target: { kind: 'menu', route: '/(menu)/india-strategies' },
        icon: { ios: 'bell.badge', android: 'notifications_active', web: 'notifications_active' },
        subtitle: 'All strategies · Telegram alerts',
      },
      {
        label: 'India auto trade',
        target: { kind: 'menu', route: '/(menu)/india-auto-trade' },
        icon: { ios: 'indianrupeesign.circle', android: 'currency_rupee', web: 'currency_rupee' },
        subtitle: 'ATM options · paper',
        india: true,
      },
    ],
  },
  {
    title: 'More',
    links: [
      {
        label: 'Notifications',
        target: { kind: 'menu', route: '/(menu)/notifications' },
        icon: { ios: 'bell', android: 'notifications', web: 'notifications' },
        subtitle: 'Auto-trade · brokers · TG',
      },
      {
        label: 'Broker accounts',
        target: { kind: 'menu', route: '/(menu)/accounts' },
        icon: { ios: 'wallet.pass', android: 'account_balance_wallet', web: 'account_balance_wallet' },
        subtitle: 'Connect · MT4/MT5',
      },
      {
        label: 'Reports',
        target: { kind: 'menu', route: '/(menu)/reports' },
        icon: { ios: 'chart.bar', android: 'bar_chart', web: 'bar_chart' },
      },
      {
        label: 'TG group signals',
        target: { kind: 'menu', route: '/(menu)/telegram-signals' },
        icon: { ios: 'paperplane', android: 'send', web: 'send' },
        subtitle: 'Telegram reader',
      },
      {
        label: 'Economic news',
        target: { kind: 'menu', route: '/(menu)/economic-news' },
        icon: { ios: 'newspaper', android: 'newspaper', web: 'newspaper' },
        subtitle: 'USD calendar · risk',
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

function TabIcon({ name, color, focused, locked }: { name: SymbolName; color: ColorValue; focused: boolean; locked?: boolean }) {
  const progress = useRef(new Animated.Value(focused ? 1 : 0)).current;
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.06] });
  const { colors } = useAppTheme();

  useEffect(() => {
    Animated.spring(progress, {
      toValue: focused ? 1 : 0,
      useNativeDriver: true,
      speed: 20,
      bounciness: 6,
    }).start();
  }, [focused, progress]);

  return (
    <View style={styles.tabIconSlot}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.tabIndicator,
          {
            backgroundColor: colors.accentDim,
            opacity: progress,
            transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) }],
          },
        ]}
      />
      <Animated.View style={[styles.tabIcon, { transform: [{ scale }] }, locked && styles.tabIconLocked]}>
        <SymbolView name={name} tintColor={color} size={23} />
      </Animated.View>
      {locked ? (
        <View style={styles.tabLock} pointerEvents="none">
          <SymbolView name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} tintColor={colors.muted} size={11} />
        </View>
      ) : null}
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
  const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
  const pathname = usePathname();
  const initial = (user?.email ?? '?').trim().charAt(0).toUpperCase() || '?';
  const sections = user?.role === 'super_admin' ? [ownerSection, ...drawerSections] : drawerSections;
  /** Tab press guard: a tab outside the plan opens the Plan screen instead (the API enforces too). */
  const lockedTab = (screen: TabScreenName) => {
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
        safeAreaInsets={{ top: 0, right: 0, bottom: 0, left: 0 }}
        screenOptions={{
          tabBarActiveTintColor: colors.accent,
          tabBarInactiveTintColor: colors.quiet,
          tabBarStyle: [
            styles.tabBar,
            {
              backgroundColor: colors.panel,
              borderTopColor: colors.line,
              borderTopWidth: StyleSheet.hairlineWidth,
              height: TAB_BAR_CONTENT_HEIGHT + TAB_BAR_PADDING_TOP + TAB_BAR_PADDING_BOTTOM + safeBottom,
              paddingTop: TAB_BAR_PADDING_TOP,
              paddingBottom: TAB_BAR_PADDING_BOTTOM + safeBottom,
            },
          ],
          tabBarLabelStyle: styles.tabLabel,
          tabBarItemStyle: styles.tabItem,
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
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={{ ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' }} color={color} focused={focused} />
            ),
          }}
        />
        <Tabs.Screen
          name="positions"
          options={{
            title: 'Positions',
            headerTitle: 'Open positions',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name={{ ios: 'list.bullet.rectangle', android: 'format_list_bulleted', web: 'format_list_bulleted' }}
                color={color}
                focused={focused}
              />
            ),
          }}
        />
        <Tabs.Screen
          name="auto-trade"
          listeners={tabListeners('auto-trade')}
          options={{
            title: 'Auto',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} color={color} focused={focused} locked={Boolean(lockedTab('auto-trade'))} />
            ),
          }}
        />
        <Tabs.Screen
          name="manual-trade"
          listeners={tabListeners('manual-trade')}
          options={{
            title: 'Multi',
            headerTitle: 'Multi-account trade',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon name={{ ios: 'arrow.left.arrow.right', android: 'sync_alt', web: 'sync_alt' }} color={color} focused={focused} locked={Boolean(lockedTab('manual-trade'))} />
            ),
          }}
        />
        <Tabs.Screen
          name="strategies"
          listeners={tabListeners('strategies')}
          options={{
            title: 'Strategy',
            tabBarIcon: ({ color, focused }) => (
              <TabIcon
                name={{ ios: 'chart.line.uptrend.xyaxis', android: 'show_chart', web: 'show_chart' }}
                color={color}
                focused={focused}
                locked={Boolean(lockedTab('strategies'))}
              />
            ),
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
                  {section.links.filter((item) => !item.india || isAdmin || access.indiaOpen).map((item) => {
                    const feature = linkFeature(item);
                    const locked = item.india ? access.indiaLocked : Boolean(feature && !access.allows(feature));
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
  tabBar: { elevation: 12, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, shadowOffset: { width: 0, height: -4 } },
  tabItem: { paddingVertical: 2 },
  tabLabel: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  tabIconSlot: { width: 58, height: 34, alignItems: 'center', justifyContent: 'center' },
  tabIndicator: { position: 'absolute', width: 52, height: 32, borderRadius: 16 },
  tabIcon: { width: 32, height: 30, alignItems: 'center', justifyContent: 'center' },
  tabIconLocked: { opacity: 0.45 },
  tabLock: { position: 'absolute', right: 10, top: 0 },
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