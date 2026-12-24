import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { verifyRazorpayWebhookSignature } from '@/lib/razorpay';

interface RazorpayWebhookPayload {
  event?: string;
  payload?: {
    payment?: {
      entity?: {
        id?: string;
        order_id?: string;
        amount?: number;
        amount_refunded?: number;
        currency?: string;
        status?: string;
        error_description?: string;
        error_reason?: string;
      };
    };
    order?: {
      entity?: {
        id?: string;
        amount?: number;
        currency?: string;
        status?: string;
      };
    };
    refund?: {
      entity?: {
        id?: string;
        payment_id?: string;
        amount?: number;
      };
    };
  };
}

export async function POST(request: NextRequest) {
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    return NextResponse.json({ error: 'Webhook secret is not configured.' }, { status: 503 });
  }

  const signature = request.headers.get('x-razorpay-signature');
  if (!signature) {
    return NextResponse.json({ error: 'Missing webhook signature.' }, { status: 401 });
  }

  // Must read raw body before parsing JSON for accurate HMAC verification
  const rawBody = await request.text();
  if (!verifyRazorpayWebhookSignature(rawBody, signature, webhookSecret)) {
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 401 });
  }

  let body: RazorpayWebhookPayload;
  try {
    body = JSON.parse(rawBody) as RazorpayWebhookPayload;
  } catch {
    return NextResponse.json({ error: 'Malformed JSON body.' }, { status: 400 });
  }

  const event = body.event || '';
  const paymentEntity = body.payload?.payment?.entity;
  const orderEntity = body.payload?.order?.entity;
  const refundEntity = body.payload?.refund?.entity;

  try {
    if (event === 'payment.captured' || event === 'order.paid') {
      const orderId = paymentEntity?.order_id || orderEntity?.id;
      const paymentId = paymentEntity?.id;
      const amount = paymentEntity?.amount ?? orderEntity?.amount;
      const currency = paymentEntity?.currency ?? orderEntity?.currency;

      if (!orderId) {
        return NextResponse.json({ received: true, ignored: true });
      }

      const payment = await prisma.payment.findUnique({
        where: { razorpayOrderId: orderId },
        include: { course: { select: { slug: true } } },
      });

      if (!payment) {
        return NextResponse.json({ received: true, ignored: true });
      }

      if (Number(amount) !== payment.amount || currency !== payment.currency) {
        console.warn('Webhook amount/currency mismatch for order:', orderId);
        return NextResponse.json({ error: 'Amount or currency mismatch.' }, { status: 400 });
      }

      await prisma.$transaction(async (tx) => {
        if (payment.status !== 'CAPTURED') {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: 'CAPTURED',
              razorpayPaymentId: paymentId || payment.razorpayPaymentId,
              verifiedVia: 'WEBHOOK',
              failureReason: null,
              paidAt: payment.paidAt || new Date(),
            },
          });
        }

        await tx.courseAccess.upsert({
          where: {
            userId_courseId: {
              userId: payment.userId,
              courseId: payment.courseId,
            },
          },
          create: {
            userId: payment.userId,
            courseId: payment.courseId,
          },
          update: {},
        });
      });

      revalidatePath('/student');
      revalidatePath(`/student/course/${payment.course.slug}`);
      revalidatePath('/admin');
    } else if (event === 'payment.failed') {
      const orderId = paymentEntity?.order_id;
      if (orderId) {
        const reason =
          paymentEntity?.error_description ||
          paymentEntity?.error_reason ||
          'Payment failed';

        await prisma.payment.updateMany({
          where: {
            razorpayOrderId: orderId,
            status: 'CREATED',
          },
          data: {
            status: 'FAILED',
            razorpayPaymentId: paymentEntity?.id || undefined,
            failureReason: String(reason).slice(0, 500),
          },
        });
      }
    } else if (event === 'refund.processed' || event === 'payment.refunded') {
      const paymentId = refundEntity?.payment_id || paymentEntity?.id;
      const orderId = paymentEntity?.order_id;

      const payment = paymentId
        ? await prisma.payment.findFirst({
            where: {
              OR: [
                { razorpayPaymentId: paymentId },
                ...(orderId ? [{ razorpayOrderId: orderId }] : []),
              ],
            },
          })
        : null;

      if (payment) {
        const refundedAmount = paymentEntity?.amount_refunded ?? refundEntity?.amount ?? payment.amount;
        const isFullRefund = Number(refundedAmount) >= payment.amount;

        await prisma.$transaction(async (tx) => {
          await tx.payment.update({
            where: { id: payment.id },
            data: {
              status: 'REFUNDED',
            },
          });

          if (isFullRefund) {
            await tx.courseAccess.deleteMany({
              where: {
                userId: payment.userId,
                courseId: payment.courseId,
              },
            });
          }
        });

        revalidatePath('/student');
        revalidatePath('/admin');
      }
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error('Razorpay webhook processing error:', error);
    return NextResponse.json({ error: 'Webhook processing failed.' }, { status: 500 });
  }
}
