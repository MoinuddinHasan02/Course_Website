'use server';

import { prisma } from '@/lib/prisma';
import { logout, requireAdmin } from '@/lib/auth';
import { generateHMAC } from '@/lib/security';
import { rateLimit, RATE_LIMIT_PROFILES, getClientIp } from '@/lib/rate-limit';
import {
  sanitizeInput,
  CertificateSchema,
  EntityIdSchema,
} from '@/lib/security/prompt-defense';
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';

async function enforceAdminMutationLimit() {
  const session = await requireAdmin();
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rl = rateLimit(`cert_mutate:${session.userId}:${clientIp}`, RATE_LIMIT_PROFILES.MUTATION);
  if (!rl.success) {
    throw new Error(`Rate limit exceeded. Try again in ${rl.retryAfter}s.`);
  }
}

export async function adminLogout() {
  await logout();
  redirect('/login');
}

export async function issueCertificate(formData: FormData) {
  await enforceAdminMutationLimit();

  const parsed = CertificateSchema.safeParse({
    studentId: sanitizeInput(formData.get('studentId')),
    courseId: sanitizeInput(formData.get('courseId')),
    recipientName: sanitizeInput(formData.get('recipientName')),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid certificate fields');
  }

  const { studentId, courseId, recipientName } = parsed.data;
  const certHash = generateHMAC(studentId, courseId);

  await prisma.certificate.create({
    data: {
      studentId,
      courseId,
      recipientName,
      certHash,
    },
  });

  revalidatePath('/admin');
}

export async function deleteCertificate(id: string) {
  await enforceAdminMutationLimit();

  const parsedId = EntityIdSchema.safeParse(id);
  if (!parsedId.success) {
    throw new Error('Invalid certificate ID');
  }

  await prisma.certificate.delete({
    where: { id: parsedId.data },
  });
  revalidatePath('/admin');
}

export async function updateCertificate(id: string, formData: FormData) {
  await enforceAdminMutationLimit();

  const parsedId = EntityIdSchema.safeParse(id);
  if (!parsedId.success) {
    throw new Error('Invalid certificate ID');
  }

  const parsed = CertificateSchema.safeParse({
    studentId: sanitizeInput(formData.get('studentId')),
    courseId: sanitizeInput(formData.get('courseId')),
    recipientName: sanitizeInput(formData.get('recipientName')),
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid certificate fields');
  }

  const issuedAtString = sanitizeInput(formData.get('issuedAt'));
  const issuedAt = issuedAtString ? new Date(issuedAtString) : new Date();
  if (Number.isNaN(issuedAt.getTime())) {
    throw new Error('Invalid issue date');
  }

  const { studentId, courseId, recipientName } = parsed.data;
  const certHash = generateHMAC(studentId, courseId);

  await prisma.certificate.update({
    where: { id: parsedId.data },
    data: {
      studentId,
      courseId,
      recipientName,
      certHash,
      issuedAt,
    },
  });

  revalidatePath('/admin');
  redirect('/admin');
}
