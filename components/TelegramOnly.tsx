import type { ReactNode } from 'react';

import { useOwnerAccess } from '@/lib/owner-access';

/** Shows Telegram group settings only to users the platform owner opened them for. */
export function TelegramOnly({ children }: { children: ReactNode }) {
  return useOwnerAccess().telegram ? <>{children}</> : null;
}
