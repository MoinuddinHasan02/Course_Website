import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { getRazorpayClient, verifyRazorpayCheckoutSignature } from '@/lib/razorpay';
import { rateLimit, RATE_LIMIT_PROFILES, getClientIp } from '@/lib/rate-limit';
import { VerifyPaymentSchema } from '@/lib/security/prompt-defense';

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const clientIp = getClientIp(request.headers);
    const rl = rateLimit(`pay_verify:${session.userId}:${clientIp}`, RATE_LIMIT_PROFILES.PAYMENT_VERIFY);
    if (!rl.success) {
      return NextResponse.json(
        { error: `Too many verification requests. Please wait ${rl.retryAfter}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = VerifyPaymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid payment payload.' },
        { status: 400 }
      );
    }

    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = parsed.data;

    const payment = await prisma.payment.findUnique({
      where: { razorpayOrderId: razorpay_order_id },
      include: {
        course: { select: { id: true, slug: true, title: true } },
      },
    });

    if (!payment) {
      return NextResponse.json({ error: 'Payment order not found.' }, { status: 404 });
    }

    // Prevent cross-user order replay
    if (payment.userId !== session.userId) {
      return NextResponse.json({ error: 'Forbidden: Order ownership mismatch.' }, { status: 403 });
    }

    // Idempotent handling if webhook already captured and provisioned access
    if (payment.status === 'CAPTURED') {
      await prisma.courseAccess.upsert({
        where: { userId_courseId: { userId: payment.userId, courseId: payment.courseId } },
        create: { userId: payment.userId, courseId: payment.courseId },
        update: {},
      });
      return NextResponse.json({
        verified: true,
        courseSlug: payment.course.slug,
      });
    }

    let rzp: ReturnType<typeof getRazorpayClient>;
    try {
      rzp = getRazorpayClient();
    } catch {
      return NextResponse.json(
        { error: 'Payment gateway is not configured on the server.' },
        { status: 503 }
      );
    }

    // 1. Cryptographic timing-safe HMAC-SHA256 verification
    const signatureValid = verifyRazorpayCheckoutSignature(
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      rzp.keySecret
    );

    if (!signatureValid) {
      await prisma.payment.updateMany({
        where: { id: payment.id, status: 'CREATED' },
        data: {
          status: 'FAILED',
          failureReason: 'Signature verification failed',
        },
      });
      return NextResponse.json({ error: 'Invalid payment signature.' }, { status: 400 });
    }

    // 2. Authoritative server-to-server verification via Razorpay Payments API
    const remotePayment = await rzp.client.payments.fetch(razorpay_payment_id);

    if (
      remotePayment.order_id !== razorpay_order_id ||
      Number(remotePayment.amount) !== payment.amount ||
      remotePayment.currency !== payment.currency
    ) {
      return NextResponse.json(
        { error: 'Payment metadata mismatch with Razorpay.' },
        { status: 400 }
      );
    }

    let finalStatus = remotePayment.status;
    if (finalStatus === 'authorized') {
      const captured = await rzp.client.payments.capture(
        razorpay_payment_id,
        payment.amount,
        payment.currency
      );
      finalStatus = captured.status;
    }

    if (finalStatus !== 'captured') {
      return NextResponse.json(
        { error: `Payment is in "${finalStatus}" state and has not been captured.` },
        { status: 402 }
      );
    }

    // 3. Atomically mark payment captured & grant course access
    await prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: 'CAPTURED',
          razorpayPaymentId: razorpay_payment_id,
          razorpaySignature: razorpay_signature,
          verifiedVia: 'CHECKOUT_VERIFY',
          failureReason: null,
          paidAt: new Date(),
        },
      });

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

    return NextResponse.json({
      verified: true,
      courseSlug: payment.course.slug,
    });
  } catch (error) {
    console.error('Razorpay verify error:', error);
    return NextResponse.json(
      { error: 'Payment verification failed. If amount was debited, access will activate automatically via webhook.' },
      { status: 500 }
    );
  }
}
