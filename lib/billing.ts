export type SubscriptionPlanId = 'starter' | 'pro' | 'nexus';
/** Original plans sold through card gateways; plans the owner adds later are sold by manual UPI only. */
export const LEGACY_PLAN_IDS: readonly string[] = ['starter', 'pro', 'nexus'];

export type BillingPlan = {
  id: string;
  kind?: 'plan' | 'addon';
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

export type BillingAddonView = { planId: string; name: string; currentPeriodEnd: string; source: string; active: boolean };

export type BillingSubscriptionResponse = {
  planId?: string;
  status?: string;
  addons?: BillingAddonView[];
  features?: string[];
  featureAccessEnforced?: boolean;
};

export type BillingUsageResponse = {
  /** Platform owner (super admin): every feature, no limits. */
  owner?: boolean;
  planId?: string;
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
  kind?: 'plan' | 'addon';
  status: string;
  utr: string;
  reviewNote?: string;
  amountInr?: number;
  createdAt?: string;
};

/** Invoice / payment receipt (no GST) from GET /billing/invoices. */
export type BillingInvoice = {
  id: string;
  invoiceNo: string;
  customerName: string;
  customerEmail: string;
  kind: 'plan' | 'addon';
  planId: string;
  description: string;
  periodStart?: string;
  periodEnd?: string;
  amountInr: number;
  amountUsd: number;
  method: 'upi' | 'complimentary';
  source: 'payment' | 'owner_grant';
  utr?: string;
  issuedAt: string;
  seller: { name: string; address: string; email: string; phone: string; pan: string; footer: string };
  note?: string;
};

export const formatInr = (n?: number) =>
  `₹${Number(n ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export const formatInvoiceDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export const invoiceMethodLabel = (inv: Pick<BillingInvoice, 'method'>) =>
  inv.method === 'complimentary' ? 'Complimentary (owner)' : 'UPI';

export type GatewayCheckoutResponse = {
  status?: string;
  url?: string;
  message?: string;
  gateway?: string;
};