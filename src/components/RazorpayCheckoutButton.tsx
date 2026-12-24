'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CreditCard, Loader2, ShieldCheck, AlertTriangle } from 'lucide-react';

interface RazorpaySuccessResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayFailureResponse {
  error?: {
    description?: string;
    reason?: string;
  };
}

interface RazorpayInstance {
  open: () => void;
  on: (event: string, handler: (response: RazorpayFailureResponse) => void) => void;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill?: {
    name?: string;
    email?: string;
  };
  theme?: {
    color?: string;
  };
  modal?: {
    ondismiss?: () => void;
  };
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>;
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => RazorpayInstance;
  }
}

function loadRazorpayScript(): Promise<boolean> {
  return new Promise((resolve) => {
    if (typeof window !== 'undefined' && window.Razorpay) {
      resolve(true);
      return;
    }

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

interface RazorpayCheckoutButtonProps {
  courseId: string;
  courseTitle: string;
  formattedPrice: string;
  label?: string;
  className?: string;
  onSuccess?: (courseSlug: string) => void;
}

export function RazorpayCheckoutButton({
  courseId,
  courseTitle,
  formattedPrice,
  label,
  className,
  onSuccess,
}: RazorpayCheckoutButtonProps) {
  const router = useRouter();
  const [status, setStatus] = useState<'idle' | 'creating' | 'checkout' | 'verifying'>('idle');
  const [error, setError] = useState<string | null>(null);

  const handlePay = async () => {
    if (status !== 'idle') return;
    setError(null);
    setStatus('creating');

    try {
      const scriptLoaded = await loadRazorpayScript();
      if (!scriptLoaded || !window.Razorpay) {
        setError('Could not load Razorpay Checkout. Please disable any script blocker and retry.');
        setStatus('idle');
        return;
      }

      const orderRes = await fetch('/api/payments/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId }),
      });

      const orderData = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok) {
        setError(orderData.error || 'Unable to initiate payment.');
        setStatus('idle');
        return;
      }

      setStatus('checkout');

      const rzp = new window.Razorpay({
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'Aejaz Training',
        description: courseTitle,
        order_id: orderData.orderId,
        prefill: orderData.prefill,
        theme: {
          color: '#eab308',
        },
        modal: {
          ondismiss: () => {
            setStatus('idle');
          },
        },
        handler: async (response: RazorpaySuccessResponse) => {
          setStatus('verifying');
          setError(null);

          try {
            const verifyRes = await fetch('/api/payments/verify', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });

            const verifyData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok || !verifyData.verified) {
              setError(
                verifyData.error ||
                  'Payment verification failed. Contact support if amount was debited.'
              );
              setStatus('idle');
              return;
            }

            if (onSuccess) {
              onSuccess(verifyData.courseSlug);
            } else {
              router.push(
                `/payment/success?orderId=${encodeURIComponent(response.razorpay_order_id)}`
              );
              router.refresh();
            }
          } catch {
            setError('Network error while verifying payment. Please refresh in a moment.');
            setStatus('idle');
          }
        },
      });

      rzp.on('payment.failed', (failure: RazorpayFailureResponse) => {
        setError(failure.error?.description || 'Payment was declined or failed. Please try again.');
        setStatus('idle');
      });

      rzp.open();
    } catch {
      setError('Unexpected error starting checkout. Please try again.');
      setStatus('idle');
    }
  };

  const buttonText =
    status === 'creating'
      ? 'Creating Secure Order...'
      : status === 'checkout'
        ? 'Complete Payment in Popup...'
        : status === 'verifying'
          ? 'Verifying Payment...'
          : label || `Pay ${formattedPrice} & Unlock Course`;

  return (
    <div className="space-y-2.5 w-full">
      <button
        type="button"
        onClick={handlePay}
        disabled={status !== 'idle'}
        className={
          className ||
          'w-full py-3 px-4 rounded-xl bg-primary text-background font-bold text-xs hover:bg-accent transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer'
        }
      >
        {status !== 'idle' ? (
          <Loader2 size={16} className="animate-spin" />
        ) : (
          <CreditCard size={16} />
        )}
        <span>{buttonText}</span>
      </button>

      {error && (
        <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-[11px] flex items-start gap-2 text-left">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <p className="text-[10px] text-muted flex items-center justify-center gap-1">
        <ShieldCheck size={12} className="text-primary" />
        256-bit Encrypted &bull; UPI, Cards, NetBanking via Razorpay
      </p>
    </div>
  );
}
