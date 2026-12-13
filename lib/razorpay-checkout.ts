import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';

import { apiFetch } from '@/lib/api';
import { gstBuyerBody, type GstBuyer } from '@/lib/gst';

type MobileCheckoutResponse = {
  order_id: string;
  checkoutUrl: string;
  planName: string;
  kind: 'plan' | 'addon';
};

type OrderStatusResponse = {
  orderId: string;
  status: 'created' | 'paid';
  planId: string;
  kind: 'plan' | 'addon';
};

export type RazorpayOutcome =
  | { status: 'paid'; message: string }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string }
  | { status: 'unknown'; message: string };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchOrderStatus(token: string, orderId: string) {
  return apiFetch<OrderStatusResponse>(`/billing/razorpay/orders/${encodeURIComponent(orderId)}`, {
    token,
    skipLoader: true,
  });
}

/**
 * Razorpay in the in-app browser: the API creates the order and serves a checkout page; Razorpay
 * posts the result to the API, which verifies the signature, activates the plan and deep-links back
 * here. The deep link only reports what happened: the order status from the API is the source of truth.
 */
export async function payWithRazorpay(token: string, planId: string, buyer?: GstBuyer | null): Promise<RazorpayOutcome> {
  // APK: tradeaimobile://plan · Expo Go: exp://<host>/--/plan
  const returnUrl = Linking.createURL('plan');
  const checkout = await apiFetch<MobileCheckoutResponse>('/billing/razorpay/mobile-checkout', {
    method: 'POST',
    token,
    body: JSON.stringify({ planId, returnUrl, ...gstBuyerBody(buyer) }),
  });

  const result = await WebBrowser.openAuthSessionAsync(checkout.checkoutUrl, returnUrl);

  let reported: string | null = null;
  let reason = '';
  if (result.type === 'success' && result.url) {
    const params = Linking.parse(result.url).queryParams ?? {};
    reported = typeof params.razorpay === 'string' ? params.razorpay : null;
    reason = typeof params.reason === 'string' ? params.reason : '';
  }

  // Backup check: the customer may have paid and closed the browser before returning.
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const order = await fetchOrderStatus(token, checkout.order_id);
      if (order.status === 'paid') {
        return { status: 'paid', message: `${checkout.planName} is now active.` };
      }
    } catch {
      // Keep the deep-link result below if the status call fails.
    }
    if (reported !== 'success') break;
    await wait(1500);
  }

  if (reported === 'failed') {
    return {
      status: 'failed',
      message:
        reason === 'signature'
          ? 'Payment could not be verified. Your plan was not changed.'
          : reason === 'activation'
            ? 'Payment received but the plan could not be activated yet. Contact support if it is not active in a few minutes.'
            : reason || 'Payment failed.',
    };
  }
  if (reported === 'success') {
    return {
      status: 'unknown',
      message: 'Payment received; activation is taking longer than usual. Open this screen again in a minute.',
    };
  }
  return { status: 'cancelled' };
}
