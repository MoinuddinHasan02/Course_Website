import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { getRazorpayClient } from '@/lib/razorpay';
import { rateLimit, RATE_LIMIT_PROFILES, getClientIp } from '@/lib/rate-limit';
import { CreateOrderSchema } from '@/lib/security/prompt-defense';

export async function POST(request: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json(
        { error: 'Please sign in or create an account to purchase this course.' },
        { status: 401 }
      );
    }

    const clientIp = getClientIp(request.headers);
    const rl = rateLimit(`pay_order:${session.userId}:${clientIp}`, RATE_LIMIT_PROFILES.PAYMENT_ORDER);
    if (!rl.success) {
      return NextResponse.json(
        { error: `Too many payment attempts. Please wait ${rl.retryAfter}s.` },
        { status: 429, headers: { 'Retry-After': String(rl.retryAfter) } }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = CreateOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || 'Invalid course selection.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, email: true, name: true, role: true, status: true },
    });

    if (!user || user.status !== 'ACTIVE') {
      return NextResponse.json(
        { error: 'Your account is inactive or unavailable.' },
        { status: 403 }
      );
    }

    // Authoritative server-side lookup of course price and existing access
    const course = await prisma.course.findFirst({
      where: { id: parsed.data.courseId, published: true },
      include: {
        accesses: {
          where: { userId: user.id },
          select: { id: true },
        },
      },
    });

    if (!course) {
      return NextResponse.json({ error: 'Course not found or unavailable.' }, { status: 404 });
    }

    if (course.accesses.length > 0 || user.role === 'ADMIN') {
      return NextResponse.json(
        { error: 'You already have active access to this course.' },
        { status: 409 }
      );
    }

    if (course.priceInPaise <= 0) {
      return NextResponse.json(
        { error: 'Online payment is not enabled for this course. Please contact admin.' },
        { status: 400 }
      );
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

    // Razorpay receipts must be <= 40 chars
    const receipt = `rcpt_${crypto.randomBytes(14).toString('hex')}`;

    const order = await rzp.client.orders.create({
      amount: course.priceInPaise,
      currency: course.currency,
      receipt,
      notes: {
        userId: user.id,
        courseId: course.id,
        courseSlug: course.slug,
      },
    });

    await prisma.payment.create({
      data: {
        userId: user.id,
        courseId: course.id,
        razorpayOrderId: order.id,
        amount: course.priceInPaise,
        currency: course.currency,
        status: 'CREATED',
        receipt,
      },
    });

    return NextResponse.json({
      orderId: order.id,
      amount: course.priceInPaise,
      currency: course.currency,
      keyId: rzp.keyId,
      course: {
        id: course.id,
        title: course.title,
        slug: course.slug,
      },
      prefill: {
        name: user.name || '',
        email: user.email,
      },
    });
  } catch (error) {
    console.error('Razorpay create-order error:', error);
    return NextResponse.json(
      { error: 'Unable to initialize payment order. Please try again.' },
      { status: 500 }
    );
  }
}
