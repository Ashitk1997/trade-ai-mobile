export type BrokerAccountLabelParts = {
  displayName?: string | null;
  brokerName: string;
  accountLogin: string;
};

export function brokerAccountTitle(account: Pick<BrokerAccountLabelParts, 'displayName' | 'brokerName'>): string {
  const custom = account.displayName?.trim();
  return custom || account.brokerName;
}

export function brokerAccountLabel(account: BrokerAccountLabelParts): string {
  return `${brokerAccountTitle(account)} · ${account.accountLogin}`;
}