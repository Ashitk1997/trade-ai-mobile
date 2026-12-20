import { router } from 'expo-router';

const HREF_TO_ROUTE: Record<string, string> = {
  '/auto-trade': '/(tabs)/auto-trade',
  '/brokers/accounts': '/(menu)/accounts',
  '/telegram-group-signals': '/(menu)/telegram-auto-trade',
  '/notifications': '/(menu)/notifications',
  '/fusion-agent': '/(menu)/fusion-agent',
  '/india-auto-trade': '/(menu)/india-auto-trade',
};

export function openPushHref(href?: string | null): void {
  if (!href?.trim()) {
    router.push('/(menu)/notifications');
    return;
  }
  const route = HREF_TO_ROUTE[href.trim()] ?? '/(menu)/notifications';
  router.push(route as '/(tabs)/auto-trade');
}