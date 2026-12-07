import { api } from '../api/client';

export interface RazorpayOrderResponse {
  mode: 'razorpay' | 'sandbox';
  key_id: string;
  order_id: string;
  amount: number;
  amount_paise: number;
  currency: string;
  description: string;
  customer: {
    name: string;
    email: string;
    contact: string;
  };
}

export interface RazorpayHandlerResult {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => {
      open: () => void;
      on: (event: string, cb: (resp: unknown) => void) => void;
    };
  }
}

export function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(window.Razorpay)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export async function openRazorpayCheckout(
  order: RazorpayOrderResponse
): Promise<RazorpayHandlerResult> {
  const loaded = await loadRazorpayScript();
  if (!loaded || !window.Razorpay) {
    throw new Error('Unable to load Razorpay Checkout SDK. Check your internet connection or use Sandbox Test Mode.');
  }

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay!({
      key: order.key_id,
      amount: order.amount_paise,
      currency: order.currency,
      name: 'Telecom Customer Support System',
      description: order.description,
      order_id: order.order_id,
      prefill: {
        name: order.customer.name,
        email: order.customer.email,
        contact: order.customer.contact,
      },
      theme: {
        color: '#2563eb',
      },
      handler: (response: RazorpayHandlerResult) => {
        resolve(response);
      },
      modal: {
        ondismiss: () => {
          reject(new Error('Payment cancelled in Razorpay Checkout.'));
        },
      },
    });

    rzp.on('payment.failed', (resp: any) => {
      const desc = resp?.error?.description || 'Razorpay payment failed.';
      reject(new Error(desc));
    });

    rzp.open();
  });
}

export async function executeRazorpayPayment(params: {
  paymentType: 'bill' | 'plan';
  customerId: string;
  billId?: string;
  planId?: string;
  forfeitExistingPlan?: boolean;
  paymentMode: 'UPI' | 'Card' | 'Net Banking';
  simulateFailure?: boolean;
  upiId?: string;
}) {
  if (params.simulateFailure) {
    throw new Error('Razorpay test failure: Payment declined by issuing bank');
  }

  if (params.paymentMode === 'UPI' && params.upiId?.trim().toLowerCase() === 'failure@razorpay') {
    throw new Error('Razorpay test UPI declined (failure@razorpay).');
  }

  const order = await api.createRazorpayOrder({
    payment_type: params.paymentType,
    customer_id: params.customerId,
    bill_id: params.billId,
    plan_id: params.planId,
    forfeit_existing_plan: params.forfeitExistingPlan,
  });

  if (order.mode === 'razorpay') {
    const checkoutResult = await openRazorpayCheckout(order);
    return api.verifyRazorpayPayment({
      payment_type: params.paymentType,
      customer_id: params.customerId,
      bill_id: params.billId,
      plan_id: params.planId,
      forfeit_existing_plan: params.forfeitExistingPlan,
      payment_mode: 'Razorpay',
      razorpay_order_id: checkoutResult.razorpay_order_id,
      razorpay_payment_id: checkoutResult.razorpay_payment_id,
      razorpay_signature: checkoutResult.razorpay_signature,
    });
  }

  const sandboxPaymentId = `pay_test_${Math.random().toString(36).slice(2, 12).toUpperCase()}`;
  return api.verifyRazorpayPayment({
    payment_type: params.paymentType,
    customer_id: params.customerId,
    bill_id: params.billId,
    plan_id: params.planId,
    forfeit_existing_plan: params.forfeitExistingPlan,
    payment_mode: params.paymentMode,
    razorpay_order_id: order.order_id,
    razorpay_payment_id: sandboxPaymentId,
    simulate_failure: params.simulateFailure,
  });
}
