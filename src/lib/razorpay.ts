import crypto from 'crypto';
import Razorpay from 'razorpay';

export interface RazorpayConfig {
  client: Razorpay;
  keyId: string;
  keySecret: string;
}

export function isRazorpayApiConfigured(): boolean {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();
  return Boolean(keyId && keySecret);
}

/**
 * Lazily initializes and returns the Razorpay server client.
 * Fails closed if credentials are missing from environment variables.
 */
export function getRazorpayClient(): RazorpayConfig {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || '').trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || '').trim();

  if (!keyId || !keySecret) {
    throw new Error('RAZORPAY_NOT_CONFIGURED');
  }

  const client = new Razorpay({
    key_id: keyId,
    key_secret: keySecret,
  });

  return { client, keyId, keySecret };
}

/**
 * Performs constant-time comparison of two hex-encoded HMAC-SHA256 signatures.
 */
function timingSafeHexEqual(expectedHex: string, actualHex: string): boolean {
  if (!/^[a-fA-F0-9]+$/.test(actualHex) || expectedHex.length !== actualHex.length) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  const actualBuf = Buffer.from(actualHex, 'hex');

  if (expectedBuf.length === 0 || expectedBuf.length !== actualBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

/**
 * Verifies the Razorpay Checkout callback signature:
 * HMAC_SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 */
export function verifyRazorpayCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string
): boolean {
  const expected = crypto
    .createHmac('sha256', keySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  return timingSafeHexEqual(expected, signature);
}

/**
 * Verifies a Razorpay Webhook signature against the raw request body:
 * HMAC_SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)
 */
export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string
): boolean {
  const expected = crypto
    .createHmac('sha256', webhookSecret)
    .update(rawBody)
    .digest('hex');

  return timingSafeHexEqual(expected, signature);
}
