import { apiFetch } from '@/lib/api';
import type { PlanFeature } from '@/lib/plan-access';

/** Owner (super admin) API calls. Every route is guarded by SuperAdminGuard on the server. */
export function ownerFetch<T>(token: string | null, path: string, init?: { method?: string; body?: unknown }) {
  return apiFetch<T>(path, {
    token,
    method: init?.method ?? 'GET',
    ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
  });
}

export type Paged<T> = { items: T[]; total: number; page: number; limit: number; pages: number };

export type OwnerOverview = {
  generatedAt: string;
  customers: { total: number; suspended: number; byStatus: Record<string, number>; byPlan: Record<string, number> };
  revenue: {
    currency: string;
    thisMonth: { amountInr: number; payments: number };
    lastMonth: { amountInr: number; payments: number };
    pendingRequests: number;
  };
  mrpc: { month: string; currency: string; totalConnectedHours: number; totalEstimatedCost: number } | null;
  live: { terminals: Record<string, number>; autoTradeSessionsOn: number; telegramConnected: number; telegramAutoTradeOn: number };
  attention: {
    orderIntentsNeedingCheck: number;
    terminalsInError: number;
    pendingPayments: number;
    expiringIn7Days: number;
    expiring: Array<{ customerId: string; email: string | null; kind: string; planId: string; endsAt: string }>;
    telegramSignalsFailed24h: number;
    tradingActionErrors24h: number;
  };
  server: { uptimeSeconds: number; memoryMb: { rss: number; heapUsed: number } };
};

export type OwnerCustomerRow = {
  id: string;
  email: string;
  role: string;
  suspended: boolean;
  banReason?: string | null;
  planId: string | null;
  status: string | null;
  currentPeriodEnd: string | null;
  activeAddons: Array<{ planId: string; currentPeriodEnd: string }>;
  brokerAccounts: number;
  telegram: { status: string; autoTradeEnabled: boolean } | null;
};

export type OwnerCustomerDetail = {
  customer: {
    id: string; email: string; role: string; suspended: boolean; createdAt: string;
    banReason?: string | null; bannedAt?: string | null; banShowMessage?: boolean | null;
  };
  subscription: {
    planId: string;
    status: string;
    currentPeriodEnd?: string;
    plan: { name: string };
    limits: { mt5Accounts: number; strategies: number };
    trial?: { active: boolean; marketDaysRemaining?: number; marketDaysTotal?: number };
    addons: Array<{ planId: string; name: string; currentPeriodEnd: string; source: string; active: boolean }>;
    features: PlanFeature[];
    usage?: { brokerAccounts: number; activeStrategies: number };
  } | null;
  brokerAccounts: Array<{ id: string; brokerName: string; accountLogin: string; platform: string; connectionStatus: string }>;
  terminals: Array<{ brokerAccountId: string; connectionStatus: string; lastError?: string }>;
  telegram: { status: string; phoneNumberMasked?: string; autoTradeEnabled?: boolean; lastError?: string } | null;
  autoTradeSessionsOn: number;
  orderIntentsNeedingCheck: number;
  mrpcThisMonth: { connectedHours: number; estimatedCost: number } | null;
  payments: Array<{ id: string; planId: string; kind?: string; amountInr: number; status: string; utr: string; createdAt: string }>;
  recentTradingActions: Array<{ id: string; action: string; outcome: string; statusCode?: number; error?: string; createdAt: string }>;
};

export type OwnerPlan = {
  id: string;
  kind: 'plan' | 'addon';
  name: string;
  priceMonthlyInr: number;
  mt5Accounts: number;
  strategies: number;
  periodType: 'market_days' | 'calendar_month';
  marketDaysInPeriod: number;
  features: string[];
  featureAccess: string[] | null;
  highlighted?: boolean;
  active: boolean;
  sortOrder: number;
  customers: number;
};

export type OwnerPlansPayload = {
  features: Array<{ key: string; label: string }>;
  featureAccessEnforced: boolean;
  plans: OwnerPlan[];
};

export type OwnerPaymentRequest = {
  id: string;
  userEmail: string;
  planId: string;
  kind?: string;
  amountInr: number;
  payerName: string;
  utr: string;
  status: string;
  screenshotDataUrl: string;
  createdAt?: string;
};

export type OwnerWallet = {
  currency: string;
  providerReportedBalance: number | null;
  providerBalanceAsOf: string | null;
  ratePerTerminalHour: number;
  lowBalanceThreshold: number;
  estimate: { estimatedBalance: number; estimatedUsageCostSinceSnapshot: number; lowBalance: boolean; usageHoursSinceSnapshot: number; note: string };
};

export type OwnerMrpcUsage = {
  month: string;
  currency: string;
  totalConnectedHours: number;
  totalEstimatedCost: number;
  rows: Array<{ customerId: string; customerEmail: string | null; terminals: number; connectedHours: number; estimatedCost: number }>;
};

export const inr = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
export const money = (n: number, currency: string) => (currency === 'INR' ? inr(n) : `${currency} ${n.toFixed(2)}`);
export const day = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString() : '—');
export const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString() : '—');
export const statusLabel = (s: string | null | undefined) =>
  s === 'past_due' ? 'Expired' : s === 'trialing' ? 'Trial' : s ?? '—';

/** A strategy on the owner's list; `enabled` is the switch for all customers. */
export type OwnerStrategyRow = { key: string; market: 'FOREX' | 'INDIA'; id: string; name: string; code: string; enabled: boolean };
export const STRATEGY_MARKETS = [['FOREX', 'Forex'], ['INDIA', 'India']] as const;
