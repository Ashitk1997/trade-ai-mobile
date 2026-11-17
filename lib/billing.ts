export type SubscriptionPlanId = 'starter' | 'pro' | 'nexus';

export type BillingPlan = {
  id: SubscriptionPlanId;
  name: string;
  priceMonthlyUsd: number;
  mt5Accounts: number;
  strategies: number;
  periodType?: 'market_days' | 'calendar_month';
  marketDaysInPeriod?: number;
  features: string[];
  highlighted?: boolean;
};

export type BillingTrial = {
  active?: boolean;
  phase?: 'free_trial' | 'starter_paid';
  marketDaysTotal?: number;
  marketDaysUsed?: number;
  marketDaysRemaining?: number;
  marketOpenDaysOnly?: boolean;
};

export type BillingUsageResponse = {
  planId?: SubscriptionPlanId;
  status?: string;
  currentPeriodEnd?: string;
  plan?: BillingPlan;
  limits?: { mt5Accounts?: number; strategies?: number };
  usage?: {
    brokerAccounts?: number;
    enabledAssignments?: number;
    enabledAutoTrade?: number;
    activeStrategies?: number;
  };
  trial?: BillingTrial;
};

export type PaymentMode = {
  activeGateway?: string;
  mode?: string;
  note?: string;
  manual?: { steps?: string[]; upiConfigured?: boolean };
};

export type ManualPaymentQuote = {
  planId: string;
  planName: string;
  amountUsd: number;
  amountInr: number;
  qrDataUrl: string;
  payeeName: string;
  upiIdMasked: string;
  reference: string;
  steps: string[];
};

export type ManualPaymentRow = {
  id: string;
  planId: string;
  status: string;
  utr: string;
  reviewNote?: string;
  amountInr?: number;
};

export type GatewayCheckoutResponse = {
  status?: string;
  url?: string;
  message?: string;
  gateway?: string;
};