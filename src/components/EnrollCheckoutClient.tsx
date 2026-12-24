'use client';

import { useActionState, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loginUserInline, registerStudentInline } from '@/app/actions/auth';
import { RazorpayCheckoutButton } from '@/components/RazorpayCheckoutButton';
import { RazorpayMePaymentBox } from '@/components/RazorpayMePaymentBox';
import { formatPriceInr } from '@/lib/utils';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  Mail,
  PlayCircle,
  ShieldCheck,
  User,
  AlertTriangle,
} from 'lucide-react';

export interface EnrollCourseItem {
  id: string;
  title: string;
  slug: string;
  description: string | null;
  level: string;
  duration: string | null;
  priceInPaise: number;
  currency: string;
  videoCount: number;
  hasAccess: boolean;
}

interface EnrollUser {
  id: string;
  email: string;
  name?: string | null;
  role: 'ADMIN' | 'STUDENT';
}

interface EnrollCheckoutClientProps {
  courses: EnrollCourseItem[];
  currentUser: EnrollUser | null;
  initialSlug?: string;
  dbError?: boolean;
  apiCheckoutEnabled?: boolean;
}

export function EnrollCheckoutClient({
  courses,
  currentUser,
  initialSlug,
  dbError,
  apiCheckoutEnabled = false,
}: EnrollCheckoutClientProps) {
  const router = useRouter();
  const defaultCourse =
    courses.find((c) => c.slug === initialSlug) ||
    courses.find((c) => c.priceInPaise > 0) ||
    courses[0] ||
    null;

  const [selectedCourseId, setSelectedCourseId] = useState<string>(defaultCourse?.id || '');
  const [authMode, setAuthMode] = useState<'register' | 'login'>('register');

  const [registerState, registerAction, registerPending] = useActionState(
    registerStudentInline,
    null
  );
  const [loginState, loginAction, loginPending] = useActionState(loginUserInline, null);

  useEffect(() => {
    if (registerState?.success || loginState?.success) {
      router.refresh();
    }
  }, [registerState?.success, loginState?.success, router]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || courses[0] || null;
  const isAuthorized = selectedCourse
    ? selectedCourse.hasAccess || currentUser?.role === 'ADMIN'
    : false;

  return (
    <div className="min-h-screen bg-background text-foreground pb-20">
      {/* Header */}
      <header className="border-b border-border bg-card/70 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-muted hover:text-foreground transition-colors"
          >
            <ArrowLeft size={15} />
            <span>Back to Home</span>
          </Link>

          <Link href="/" className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-primary to-accent flex items-center justify-center font-bold text-background text-xs font-heading">
              A
            </div>
            <span className="font-heading font-black tracking-tight text-sm">AEJAZ TRAINING</span>
          </Link>

          <Link
            href={currentUser ? '/student' : '/login'}
            className="text-xs font-bold text-primary hover:underline"
          >
            {currentUser ? 'My Classroom' : 'Student Login'}
          </Link>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 pt-10 space-y-8">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-bold uppercase tracking-wider mb-3">
            <ShieldCheck size={14} />
            Secure Course Enrollment
          </div>
          <h1 className="text-3xl md:text-4xl font-heading font-black tracking-tight">
            Enroll & Unlock <span className="gold-gradient">Instant Access</span>
          </h1>
          <p className="text-sm text-muted mt-1.5 max-w-2xl">
            {apiCheckoutEnabled
              ? 'Select your training program below and complete payment securely via Razorpay. Course access is activated automatically upon verified payment.'
              : 'Pay via our official Razorpay.me handle (@aejaztraining). After verifying your payment in Razorpay Dashboard, the admin will activate your student classroom access.'}
          </p>
        </div>

        {!selectedCourse ? (
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 p-6 rounded-2xl bg-card border border-primary/40 shadow-lg space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-secondary text-foreground uppercase tracking-wider">
                  45-Day Cohort Program
                </span>
                <span className="text-lg font-heading font-black text-primary">
                  Official Razorpay.me
                </span>
              </div>

              <h2 className="text-2xl font-heading font-black text-foreground">
                Primavera P6 Training for Planning Engineers
              </h2>

              <p className="text-xs text-muted leading-relaxed">
                Complete real-world EPC project planning, CPM scheduling, cost &amp; resource loading, earned value management, and forensic delay analysis (ADNOC &amp; Aramco case studies).
              </p>

              <div className="pt-4 border-t border-border/60 space-y-2 text-xs text-muted">
                <p className="font-bold text-foreground">How Enrollment Works:</p>
                <p>1. Click &ldquo;Pay via Razorpay.me&rdquo; and enter the batch fee shared by the instructor.</p>
                <p>2. Share your Razorpay Payment ID or screenshot on WhatsApp.</p>
                <p>3. Once verified in our Razorpay Dashboard, your Student Classroom login is activated.</p>
              </div>

              {dbError && (
                <p className="text-[11px] text-amber-400/90 pt-2">
                  Note: Course catalog database is not connected in this local environment yet; direct Razorpay.me enrollment is active below.
                </p>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="p-6 rounded-2xl bg-card border border-border shadow-xl space-y-5">
                <div className="pb-4 border-b border-border">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted block mb-1">
                    Official Payment Handle
                  </span>
                  <h3 className="text-lg font-heading font-bold text-foreground">
                    razorpay.me/@aejaztraining
                  </h3>
                </div>

                <RazorpayMePaymentBox courseTitle="Primavera P6 Training for Planning Engineers" />
              </div>
            </div>
          </div>
        ) : (
          <div className="grid lg:grid-cols-12 gap-8 items-start">
            {/* Course Selection Column */}
            <div className="lg:col-span-7 space-y-4">
              <h2 className="text-xs font-bold uppercase tracking-wider text-muted">
                1. Choose Training Program ({courses.length})
              </h2>

              <div className="space-y-4">
                {courses.map((course) => {
                  const isSelected = course.id === selectedCourse.id;
                  const priceLabel = formatPriceInr(course.priceInPaise);

                  return (
                    <button
                      key={course.id}
                      type="button"
                      onClick={() => setSelectedCourseId(course.id)}
                      className={`w-full text-left p-6 rounded-2xl border transition-all cursor-pointer ${
                        isSelected
                          ? 'bg-primary/5 border-primary shadow-lg shadow-primary/10'
                          : 'bg-card border-border hover:border-primary/40'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <span className="text-[11px] font-bold px-2.5 py-1 rounded-md bg-secondary text-foreground uppercase tracking-wider">
                          {course.level}
                        </span>

                        <div className="flex items-center gap-2">
                          {course.hasAccess && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-green-400 bg-green-500/10 px-2.5 py-0.5 rounded-full border border-green-500/20">
                              <CheckCircle2 size={12} />
                              Enrolled
                            </span>
                          )}
                          <span className="text-lg font-heading font-black text-primary">
                            {course.priceInPaise > 0 ? priceLabel : 'Custom Fee'}
                          </span>
                        </div>
                      </div>

                      <h3 className="text-xl font-heading font-bold text-foreground mb-2">
                        {course.title}
                      </h3>
                      <p className="text-xs text-muted leading-relaxed mb-4">
                        {course.description ||
                          'Hands-on Primavera P6 project planning, CPM scheduling, and delay analysis.'}
                      </p>

                      <div className="flex flex-wrap items-center gap-5 text-xs text-muted pt-3 border-t border-border/60">
                        <span className="flex items-center gap-1.5">
                          <PlayCircle size={14} className="text-primary" />
                          {course.videoCount} {course.videoCount === 1 ? 'Lecture' : 'Lectures'}
                        </span>
                        {course.duration && (
                          <span className="flex items-center gap-1.5">
                            <Clock size={14} />
                            {course.duration}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Checkout / Auth Column */}
            <div className="lg:col-span-5">
              <div className="p-6 rounded-2xl bg-card border border-border shadow-xl sticky top-24 space-y-6">
                <div className="pb-4 border-b border-border">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-muted block mb-1">
                    Order Summary
                  </span>
                  <h2 className="text-lg font-heading font-bold text-foreground">
                    {selectedCourse.title}
                  </h2>
                  <div className="flex items-baseline justify-between mt-3">
                    <span className="text-xs text-muted">Total Payable</span>
                    <span className="text-2xl font-heading font-black text-primary">
                      {selectedCourse.priceInPaise > 0
                        ? formatPriceInr(selectedCourse.priceInPaise)
                        : 'Contact Admin'}
                    </span>
                  </div>
                </div>

                {!currentUser ? (
                  <div className="space-y-4">
                    <div className="flex rounded-xl bg-secondary p-1">
                      <button
                        type="button"
                        onClick={() => setAuthMode('register')}
                        className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                          authMode === 'register'
                            ? 'bg-primary text-background shadow'
                            : 'text-muted hover:text-foreground'
                        }`}
                      >
                        New Student
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuthMode('login')}
                        className={`flex-1 py-2 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                          authMode === 'login'
                            ? 'bg-primary text-background shadow'
                            : 'text-muted hover:text-foreground'
                        }`}
                      >
                        Existing Student
                      </button>
                    </div>

                    {authMode === 'register' ? (
                      <form action={registerAction} className="space-y-3">
                        <p className="text-xs text-muted">
                          Create your student classroom account to link your course access after payment.
                        </p>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-1">
                            Full Name
                          </label>
                          <div className="relative">
                            <input
                              type="text"
                              name="name"
                              required
                              placeholder="Your full name"
                              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-background border border-border text-xs text-foreground focus:border-primary outline-none"
                            />
                            <User size={14} className="absolute left-3 top-3 text-muted" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-1">
                            Email Address
                          </label>
                          <div className="relative">
                            <input
                              type="email"
                              name="email"
                              required
                              placeholder="you@example.com"
                              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-background border border-border text-xs text-foreground focus:border-primary outline-none"
                            />
                            <Mail size={14} className="absolute left-3 top-3 text-muted" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-1">
                            Create Password (min 6 chars)
                          </label>
                          <div className="relative">
                            <input
                              type="password"
                              name="password"
                              required
                              minLength={6}
                              placeholder="••••••••"
                              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-background border border-border text-xs text-foreground focus:border-primary outline-none"
                            />
                            <Lock size={14} className="absolute left-3 top-3 text-muted" />
                          </div>
                        </div>

                        {registerState?.error && (
                          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2">
                            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                            <span>{registerState.error}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={registerPending}
                          className="w-full py-3 rounded-xl bg-primary text-background font-bold text-xs hover:bg-accent transition-all cursor-pointer disabled:opacity-60"
                        >
                          {registerPending ? 'Creating Account...' : 'Continue to Payment'}
                        </button>
                      </form>
                    ) : (
                      <form action={loginAction} className="space-y-3">
                        <p className="text-xs text-muted">
                          Sign in to your existing student account to proceed with payment.
                        </p>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-1">
                            Email Address
                          </label>
                          <div className="relative">
                            <input
                              type="email"
                              name="email"
                              required
                              placeholder="you@example.com"
                              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-background border border-border text-xs text-foreground focus:border-primary outline-none"
                            />
                            <Mail size={14} className="absolute left-3 top-3 text-muted" />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-muted mb-1">
                            Password
                          </label>
                          <div className="relative">
                            <input
                              type="password"
                              name="password"
                              required
                              placeholder="••••••••"
                              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-background border border-border text-xs text-foreground focus:border-primary outline-none"
                            />
                            <Lock size={14} className="absolute left-3 top-3 text-muted" />
                          </div>
                        </div>

                        {loginState?.error && (
                          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400 text-xs flex items-start gap-2">
                            <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                            <span>{loginState.error}</span>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={loginPending}
                          className="w-full py-3 rounded-xl bg-primary text-background font-bold text-xs hover:bg-accent transition-all cursor-pointer disabled:opacity-60"
                        >
                          {loginPending ? 'Signing In...' : 'Sign In & Continue'}
                        </button>
                      </form>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="p-3.5 rounded-xl bg-secondary/60 border border-border flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[10px] uppercase tracking-wider text-muted font-bold">
                          Signed In As
                        </p>
                        <p className="text-xs font-semibold text-foreground truncate">
                          {currentUser.name || currentUser.email}
                        </p>
                        <p className="text-[11px] text-muted truncate font-mono">
                          {currentUser.email}
                        </p>
                      </div>
                      <CheckCircle2 size={18} className="text-green-400 shrink-0" />
                    </div>

                    {isAuthorized ? (
                      <Link
                        href={`/student/course/${selectedCourse.slug}`}
                        className="w-full py-3 px-4 rounded-xl bg-green-500 text-background font-bold text-xs hover:bg-green-400 transition-all flex items-center justify-center gap-2"
                      >
                        <PlayCircle size={16} />
                        <span>Already Enrolled &mdash; Enter Classroom</span>
                      </Link>
                    ) : apiCheckoutEnabled && selectedCourse.priceInPaise > 0 ? (
                      <RazorpayCheckoutButton
                        courseId={selectedCourse.id}
                        courseTitle={selectedCourse.title}
                        formattedPrice={formatPriceInr(selectedCourse.priceInPaise)}
                      />
                    ) : (
                      <RazorpayMePaymentBox
                        courseTitle={selectedCourse.title}
                        formattedPrice={formatPriceInr(selectedCourse.priceInPaise)}
                        studentEmail={currentUser.email}
                      />
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
