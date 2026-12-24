import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { requireAuth } from '@/lib/auth';
import { formatPriceInr } from '@/lib/utils';
import { PrintReceiptButton } from '@/components/PrintReceiptButton';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  PlayCircle,
  ShieldCheck,
} from 'lucide-react';

export const dynamic = 'force-dynamic';

interface PaymentSuccessPageProps {
  searchParams: Promise<{ orderId?: string }>;
}

export default async function PaymentSuccessPage({ searchParams }: PaymentSuccessPageProps) {
  const session = await requireAuth();
  const { orderId } = await searchParams;
  const cleanOrderId = (orderId || '').trim();

  if (!process.env.DATABASE_URL || !cleanOrderId || !/^order_[A-Za-z0-9]+$/.test(cleanOrderId)) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full p-8 rounded-3xl bg-card border border-border text-center space-y-4 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mx-auto flex items-center justify-center">
            <AlertTriangle size={26} />
          </div>
          <h1 className="text-2xl font-heading font-black">Payment Details Not Found</h1>
          <p className="text-xs text-muted leading-relaxed">
            We could not find a verified Razorpay order matching this request. Please check your student dashboard or contact support if your payment was debited.
          </p>
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href="/student"
              className="px-5 py-2.5 rounded-xl bg-primary text-background font-bold text-xs hover:bg-accent transition-all"
            >
              Go to Student Dashboard
            </Link>
            <Link
              href="/enroll"
              className="px-5 py-2.5 rounded-xl bg-secondary border border-border text-foreground font-semibold text-xs hover:bg-secondary/80 transition-all"
            >
              Back to Enrollment
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const payment = await prisma.payment.findUnique({
    where: { razorpayOrderId: cleanOrderId },
    include: {
      course: {
        select: { id: true, title: true, slug: true, duration: true, level: true },
      },
      user: {
        select: { id: true, name: true, email: true },
      },
    },
  });

  // Enforce strict ownership and verified CAPTURED status — never trust URL query params alone
  const isOwner = payment && (payment.userId === session.userId || session.role === 'ADMIN');

  if (!payment || !isOwner) {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full p-8 rounded-3xl bg-card border border-border text-center space-y-4 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-red-500/10 border border-red-500/20 text-red-400 mx-auto flex items-center justify-center">
            <AlertTriangle size={26} />
          </div>
          <h1 className="text-2xl font-heading font-black">Unauthorized or Unknown Order</h1>
          <p className="text-xs text-muted leading-relaxed">
            This payment record does not belong to your account or does not exist.
          </p>
          <Link
            href="/student"
            className="inline-flex px-5 py-2.5 rounded-xl bg-primary text-background font-bold text-xs hover:bg-accent transition-all"
          >
            Return to Student Dashboard
          </Link>
        </div>
      </div>
    );
  }

  if (payment.status !== 'CAPTURED') {
    return (
      <div className="min-h-screen bg-background text-foreground flex items-center justify-center px-4 py-16">
        <div className="max-w-lg w-full p-8 rounded-3xl bg-card border border-border text-center space-y-4 shadow-xl">
          <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 mx-auto flex items-center justify-center">
            <Clock size={26} />
          </div>
          <h1 className="text-2xl font-heading font-black">
            Payment Status: {payment.status}
          </h1>
          <p className="text-xs text-muted leading-relaxed">
            Order <span className="font-mono text-foreground">{payment.razorpayOrderId}</span> is currently in <strong>{payment.status}</strong> state. If your payment was debited, access will activate automatically once Razorpay confirms capture.
          </p>
          {payment.failureReason && (
            <p className="text-xs text-red-400">{payment.failureReason}</p>
          )}
          <div className="pt-2 flex flex-col sm:flex-row gap-3 justify-center">
            <Link
              href={`/student/course/${payment.course.slug}`}
              className="px-5 py-2.5 rounded-xl bg-primary text-background font-bold text-xs hover:bg-accent transition-all"
            >
              Check Course Access
            </Link>
            <Link
              href="/student"
              className="px-5 py-2.5 rounded-xl bg-secondary border border-border text-foreground font-semibold text-xs"
            >
              Student Dashboard
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const paidDate = new Date(payment.paidAt || payment.updatedAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return (
    <div className="min-h-screen bg-background text-foreground px-4 py-14 flex items-center justify-center">
      <div className="max-w-2xl w-full rounded-3xl bg-card border border-green-500/30 shadow-2xl overflow-hidden">
        {/* Top Confirmation Banner */}
        <div className="p-8 bg-green-500/10 border-b border-green-500/20 text-center">
          <div className="w-16 h-16 rounded-2xl bg-green-500/15 border border-green-500/30 text-green-400 mx-auto flex items-center justify-center mb-4">
            <CheckCircle2 size={32} />
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-green-500/15 border border-green-500/30 text-green-300 text-[11px] font-bold uppercase tracking-wider mb-3">
            <ShieldCheck size={13} />
            Cryptographically Verified Payment
          </div>
          <h1 className="text-3xl font-heading font-black text-foreground tracking-tight">
            Payment Successful
          </h1>
          <p className="text-sm text-muted mt-1.5">
            Thank you, <strong className="text-foreground">{payment.user.name || payment.user.email}</strong>. Your enrollment in <strong className="text-foreground">{payment.course.title}</strong> is now active.
          </p>
        </div>

        {/* Verified Payment Details */}
        <div className="p-8 space-y-6">
          <div className="grid sm:grid-cols-2 gap-4 p-5 rounded-2xl bg-secondary/40 border border-border text-xs">
            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted font-bold block mb-1">
                Course Enrolled
              </span>
              <span className="font-bold text-foreground text-sm">{payment.course.title}</span>
              {payment.course.duration && (
                <span className="block text-[11px] text-muted mt-0.5">{payment.course.duration}</span>
              )}
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted font-bold block mb-1">
                Amount Paid
              </span>
              <span className="font-heading font-black text-primary text-xl">
                {formatPriceInr(payment.amount)}
              </span>
              <span className="ml-1.5 text-[11px] text-muted font-mono">{payment.currency}</span>
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted font-bold block mb-1">
                Razorpay Payment ID
              </span>
              <span className="font-mono text-foreground break-all">
                {payment.razorpayPaymentId || 'Verified'}
              </span>
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted font-bold block mb-1">
                Razorpay Order ID
              </span>
              <span className="font-mono text-foreground break-all">{payment.razorpayOrderId}</span>
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted font-bold block mb-1">
                Receipt Reference
              </span>
              <span className="font-mono text-muted break-all">{payment.receipt}</span>
            </div>

            <div>
              <span className="text-[10px] uppercase tracking-wider text-muted font-bold block mb-1">
                Payment Date &amp; Verification
              </span>
              <span className="text-foreground font-medium block">{paidDate}</span>
              {payment.verifiedVia && (
                <span className="text-[10px] text-green-400 font-mono">
                  Verified via {payment.verifiedVia}
                </span>
              )}
            </div>

            <div className="sm:col-span-2 pt-3 border-t border-border/60">
              <span className="text-[10px] uppercase tracking-wider text-muted font-bold block mb-1">
                Student Account
              </span>
              <span className="font-mono text-foreground">{payment.user.email}</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2 print:hidden">
            <Link
              href={`/student/course/${payment.course.slug}?enrolled=1`}
              className="flex-1 min-w-[200px] py-3 px-5 rounded-xl bg-primary text-background font-bold text-xs hover:bg-accent transition-all flex items-center justify-center gap-2 shadow-lg shadow-primary/20"
            >
              <PlayCircle size={16} />
              <span>Enter Classroom Now</span>
              <ArrowRight size={15} />
            </Link>

            <PrintReceiptButton />

            <Link
              href="/student"
              className="px-4 py-3 rounded-xl bg-secondary border border-border text-muted font-semibold text-xs hover:text-foreground transition-all"
            >
              My Courses
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
