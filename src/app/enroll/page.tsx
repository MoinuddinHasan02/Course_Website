import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { isRazorpayApiConfigured } from '@/lib/razorpay';
import { EnrollCheckoutClient } from '@/components/EnrollCheckoutClient';

export const dynamic = 'force-dynamic';

interface EnrollPageProps {
  searchParams: Promise<{ course?: string }>;
}

export default async function EnrollPage({ searchParams }: EnrollPageProps) {
  const session = await getSession();
  const { course: initialSlug } = await searchParams;

  interface CourseQueryRow {
    id: string;
    title: string;
    slug: string;
    description: string | null;
    level: string;
    duration: string | null;
    priceInPaise: number;
    currency: string;
    _count?: { videos: number };
    accesses?: { id: string }[];
  }

  let courses: CourseQueryRow[] = [];
  let dbError = false;

  if (!process.env.DATABASE_URL) {
    dbError = true;
  } else {
    try {
      courses = await prisma.course.findMany({
        where: { published: true },
        include: {
          _count: {
            select: { videos: true },
          },
          ...(session
            ? {
                accesses: {
                  where: { userId: session.userId },
                  select: { id: true },
                },
              }
            : {}),
        },
        orderBy: { order: 'asc' },
      });
    } catch {
      dbError = true;
    }
  }

  const mappedCourses = courses.map((course) => ({
    id: course.id,
    title: course.title,
    slug: course.slug,
    description: course.description,
    level: course.level,
    duration: course.duration,
    priceInPaise: course.priceInPaise,
    currency: course.currency,
    videoCount: course._count?.videos ?? 0,
    hasAccess: Array.isArray(course.accesses) ? course.accesses.length > 0 : false,
  }));

  return (
    <EnrollCheckoutClient
      courses={mappedCourses}
      currentUser={
        session
          ? {
              id: session.userId,
              email: session.email,
              name: session.name,
              role: session.role,
            }
          : null
      }
      initialSlug={initialSlug}
      dbError={dbError}
      apiCheckoutEnabled={isRazorpayApiConfigured()}
    />
  );
}
