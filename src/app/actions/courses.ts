'use server';

import { prisma } from '@/lib/prisma';
import { requireAdmin } from '@/lib/auth';
import { rateLimit, RATE_LIMIT_PROFILES, getClientIp } from '@/lib/rate-limit';
import {
  sanitizeInput,
  CourseSchema,
  VideoSchema,
  StudentCreateSchema,
  EntityIdSchema,
} from '@/lib/security/prompt-defense';
import { hash } from 'bcryptjs';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';

async function enforceAdminCourseLimit() {
  const session = await requireAdmin();
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rl = rateLimit(`admin_mutate:${session.userId}:${clientIp}`, RATE_LIMIT_PROFILES.MUTATION);
  if (!rl.success) {
    throw new Error(`Rate limit exceeded. Please wait ${rl.retryAfter}s.`);
  }
}

// ==========================================
// COURSE MANAGEMENT (ADMIN)
// ==========================================

export async function createCourse(formData: FormData) {
  await requireAdmin();
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rl = rateLimit(`admin_mutate:${clientIp}`, RATE_LIMIT_PROFILES.MUTATION);
  if (!rl.success) {
    throw new Error(`Rate limit exceeded. Please wait ${rl.retryAfter}s.`);
  }

  const rawData = {
    title: sanitizeInput(formData.get('title')),
    slug: sanitizeInput(formData.get('slug')),
    description: sanitizeInput(formData.get('description')),
    level: sanitizeInput(formData.get('level')) || 'All Levels',
    duration: sanitizeInput(formData.get('duration')),
    priceInRupees: formData.get('priceInRupees') ?? 0,
  };

  const parsed = CourseSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Validation failed');
  }

  // Check slug uniqueness
  const existing = await prisma.course.findUnique({
    where: { slug: parsed.data.slug },
  });
  if (existing) {
    throw new Error('A course with this URL slug already exists.');
  }

  const priceInPaise = Math.round(parsed.data.priceInRupees * 100);

  await prisma.course.create({
    data: {
      title: parsed.data.title,
      slug: parsed.data.slug,
      description: parsed.data.description,
      level: parsed.data.level,
      duration: parsed.data.duration,
      priceInPaise,
      currency: 'INR',
    },
  });

  revalidatePath('/admin');
  revalidatePath('/student');
  revalidatePath('/enroll');
}

export async function updateCoursePrice(formData: FormData) {
  await requireAdmin();
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rl = rateLimit(`admin_mutate:${clientIp}`, RATE_LIMIT_PROFILES.MUTATION);
  if (!rl.success) {
    throw new Error(`Rate limit exceeded. Please wait ${rl.retryAfter}s.`);
  }

  const courseId = sanitizeInput(formData.get('courseId'));
  const rawPrice = Number(formData.get('priceInRupees'));

  if (!courseId || !Number.isFinite(rawPrice) || rawPrice < 0 || rawPrice > 1000000) {
    throw new Error('Invalid course price (must be between ₹0 and ₹10,00,000).');
  }

  await prisma.course.update({
    where: { id: courseId },
    data: {
      priceInPaise: Math.round(rawPrice * 100),
      currency: 'INR',
    },
  });

  revalidatePath('/admin');
  revalidatePath('/student');
  revalidatePath('/enroll');
}

export async function deleteCourse(courseId: string) {
  await enforceAdminCourseLimit();
  const parsedId = EntityIdSchema.safeParse(courseId);
  if (!parsedId.success) {
    throw new Error('Invalid course ID');
  }
  await prisma.course.delete({
    where: { id: parsedId.data },
  });
  revalidatePath('/admin');
  revalidatePath('/student');
  revalidatePath('/enroll');
}

// ==========================================
// VIDEO MANAGEMENT (ADMIN)
// ==========================================

export async function addVideo(formData: FormData) {
  await requireAdmin();
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rl = rateLimit(`admin_mutate:${clientIp}`, RATE_LIMIT_PROFILES.MUTATION);
  if (!rl.success) {
    throw new Error(`Rate limit exceeded. Please wait ${rl.retryAfter}s.`);
  }

  const courseId = sanitizeInput(formData.get('courseId'));
  const title = sanitizeInput(formData.get('title'));
  const description = sanitizeInput(formData.get('description'));
  const videoUrl = sanitizeInput(formData.get('videoUrl'));
  const duration = sanitizeInput(formData.get('duration'));
  const order = parseInt(formData.get('order') as string, 10) || 0;
  const isFreePreview = formData.get('isFreePreview') === 'true';

  const parsed = VideoSchema.safeParse({
    courseId,
    title,
    description,
    videoUrl,
    duration,
    order,
    isFreePreview,
  });

  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Validation failed');
  }

  await prisma.video.create({
    data: parsed.data,
  });

  revalidatePath('/admin');
  revalidatePath(`/student/course/${courseId}`);
}

export async function deleteVideo(videoId: string) {
  await enforceAdminCourseLimit();
  const parsedId = EntityIdSchema.safeParse(videoId);
  if (!parsedId.success) {
    throw new Error('Invalid video ID');
  }
  await prisma.video.delete({
    where: { id: parsedId.data },
  });
  revalidatePath('/admin');
}

// ==========================================
// STUDENT & ACCESS MANAGEMENT (ADMIN)
// ==========================================

export async function createStudent(formData: FormData) {
  await requireAdmin();
  const reqHeaders = await headers();
  const clientIp = getClientIp(reqHeaders);

  const rl = rateLimit(`admin_mutate:${clientIp}`, RATE_LIMIT_PROFILES.MUTATION);
  if (!rl.success) {
    throw new Error(`Rate limit exceeded. Please wait ${rl.retryAfter}s.`);
  }

  const rawData = {
    name: sanitizeInput(formData.get('name')),
    email: sanitizeInput(formData.get('email')).toLowerCase(),
    password: formData.get('password') as string,
  };

  const parsed = StudentCreateSchema.safeParse(rawData);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message || 'Invalid student data');
  }

  const existing = await prisma.user.findUnique({
    where: { email: parsed.data.email },
  });
  if (existing) {
    throw new Error('A user with this email already exists.');
  }

  const hashedPassword = await hash(parsed.data.password, 10);

  await prisma.user.create({
    data: {
      name: parsed.data.name,
      email: parsed.data.email,
      password: hashedPassword,
      role: 'STUDENT',
      status: 'ACTIVE',
    },
  });

  revalidatePath('/admin');
}

export async function deleteStudent(studentId: string) {
  await enforceAdminCourseLimit();
  const parsedId = EntityIdSchema.safeParse(studentId);
  if (!parsedId.success) {
    throw new Error('Invalid student ID');
  }
  await prisma.user.deleteMany({
    where: { id: parsedId.data, role: 'STUDENT' },
  });
  revalidatePath('/admin');
}

export async function toggleCourseAccess(userId: string, courseId: string, grant: boolean) {
  await enforceAdminCourseLimit();

  const parsedUserId = EntityIdSchema.safeParse(userId);
  const parsedCourseId = EntityIdSchema.safeParse(courseId);
  if (!parsedUserId.success || !parsedCourseId.success) {
    throw new Error('Invalid user or course ID');
  }

  if (grant) {
    // Upsert access
    await prisma.courseAccess.upsert({
      where: {
        userId_courseId: { userId: parsedUserId.data, courseId: parsedCourseId.data },
      },
      create: {
        userId: parsedUserId.data,
        courseId: parsedCourseId.data,
      },
      update: {},
    });
  } else {
    // Revoke access
    await prisma.courseAccess.deleteMany({
      where: {
        userId: parsedUserId.data,
        courseId: parsedCourseId.data,
      },
    });
  }

  revalidatePath('/admin');
  revalidatePath('/student');
  revalidatePath('/enroll');
}
