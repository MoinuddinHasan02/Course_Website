'use server';

import { prisma } from '@/lib/prisma';
import { createSession, logout } from '@/lib/auth';
import { rateLimit, getClientIp } from '@/lib/rate-limit';
import {
  checkPromptInjection,
  LoginSchema,
  StudentCreateSchema,
  sanitizeInput,
} from '@/lib/security/prompt-defense';
import { compare, hash } from 'bcryptjs';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';

export interface AuthActionState {
  error?: string;
  success?: boolean;
}

async function authenticateCredentials(
  formData: FormData
): Promise<
  | { ok: true; user: { id: string; email: string; name: string | null; role: 'ADMIN' | 'STUDENT' } }
  | { ok: false; error: string }
> {
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rawEmail = formData.get('email');
  const rawPassword = formData.get('password');

  if (typeof rawEmail === 'string' && checkPromptInjection(rawEmail).isMalicious) {
    return { ok: false, error: 'Invalid input format detected.' };
  }

  const parseResult = LoginSchema.safeParse({
    email: rawEmail,
    password: rawPassword,
  });

  if (!parseResult.success) {
    return { ok: false, error: parseResult.error.issues[0]?.message || 'Invalid credentials' };
  }

  const email = parseResult.data.email.toLowerCase().trim();
  const password = parseResult.data.password;

  // Combine per-IP and per-account rate limiting
  const ipRl = rateLimit(`auth_login_ip:${clientIp}`, { limit: 15, windowMs: 60 * 1000 });
  if (!ipRl.success) {
    return {
      ok: false,
      error: `Too many login attempts. Please wait ${ipRl.retryAfter} seconds before trying again.`,
    };
  }

  const acctRl = rateLimit(`auth_login_acct:${email}`, { limit: 8, windowMs: 60 * 1000 });
  if (!acctRl.success) {
    return {
      ok: false,
      error: `Too many login attempts for this account. Please wait ${acctRl.retryAfter} seconds.`,
    };
  }

  let user: {
    id: string;
    email: string;
    name: string | null;
    password: string;
    role: 'ADMIN' | 'STUDENT';
    status: string;
  } | null = null;

  if (!process.env.DATABASE_URL) {
    return {
      ok: false,
      error: 'Database is not configured yet. Set DATABASE_URL in .env to enable sign-in.',
    };
  }

  try {
    user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        name: true,
        password: true,
        role: true,
        status: true,
      },
    });
  } catch {
    return {
      ok: false,
      error: 'Authentication service is temporarily unavailable. Please try again shortly.',
    };
  }

  if (!user) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  if (user.status !== 'ACTIVE') {
    return { ok: false, error: 'Your account is suspended. Please contact the administrator.' };
  }

  const isValid = await compare(password, user.password);
  if (!isValid) {
    return { ok: false, error: 'Invalid email or password.' };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
  };
}

export async function loginUser(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const result = await authenticateCredentials(formData);
  if (!result.ok) {
    return { error: result.error };
  }

  await createSession(result.user);

  if (result.user.role === 'ADMIN') {
    redirect('/admin');
  } else {
    redirect('/student');
  }
}

export async function logoutUser() {
  await logout();
  redirect('/login');
}

export async function loginUserInline(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const result = await authenticateCredentials(formData);
  if (!result.ok) {
    return { error: result.error };
  }

  await createSession(result.user);
  return { success: true };
}

export async function registerStudentInline(
  _prevState: AuthActionState | null,
  formData: FormData
): Promise<AuthActionState> {
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rlResult = rateLimit(`auth_register:${clientIp}`, { limit: 10, windowMs: 60 * 1000 });
  if (!rlResult.success) {
    return {
      error: `Too many registration attempts. Please wait ${rlResult.retryAfter} seconds.`,
    };
  }

  const rawData = {
    name: sanitizeInput(formData.get('name')),
    email: sanitizeInput(formData.get('email')).toLowerCase(),
    password: formData.get('password') as string,
  };

  const parsed = StudentCreateSchema.safeParse(rawData);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || 'Invalid registration details.' };
  }

  if (!process.env.DATABASE_URL) {
    return {
      error: 'Database is not configured yet. Set DATABASE_URL in .env to create an account.',
    };
  }

  try {
    const existing = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true },
    });

    if (existing) {
      return { error: 'An account with this email already exists. Please sign in instead.' };
    }

    const hashedPassword = await hash(parsed.data.password, 10);

    const student = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email: parsed.data.email,
        password: hashedPassword,
        role: 'STUDENT',
        status: 'ACTIVE',
      },
    });

    await createSession({
      id: student.id,
      email: student.email,
      name: student.name,
      role: 'STUDENT',
    });

    return { success: true };
  } catch (err) {
    console.error('Database error during student registration:', err);
    return { error: 'Unable to create account right now. Please try again shortly.' };
  }
}
