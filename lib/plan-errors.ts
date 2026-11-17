import { ApiError } from '@/lib/api';

/** User-friendly copy for billing / entitlements (403 from API). */
export function describePlanError(error: unknown, fallback = 'Request failed.'): string {
  if (error instanceof ApiError) {
    if (error.status === 403) {
      return `${error.message} Open the Plan tab to upgrade or renew.`;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return fallback;
}