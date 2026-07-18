import { Router } from 'express';
import { env } from '../env.js';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { getPlatformSettings } from '../settings.js';

export const adminRouter = Router();
adminRouter.use(requireAuth, requireRole('ADMIN'));

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

adminRouter.get('/dashboard', async (_req, res) => {
  const sixWeeksAgo = new Date(Date.now() - 6 * WEEK_MS);

  const [
    teachers,
    students,
    activeClasses,
    publishedTopics,
    premiumCount,
    pendingSubmissions,
    recentSignups,
    recentPublishedTopics,
    recentUsers,
    settings,
  ] = await Promise.all([
    prisma.user.count({ where: { role: 'TEACHER' } }),
    prisma.user.count({ where: { role: 'STUDENT' } }),
    prisma.classRoom.count({ where: { active: true } }),
    prisma.topic.count({ where: { status: 'PUBLISHED' } }),
    prisma.teacherSubscription.count({ where: { tier: 'PREMIUM', status: 'ACTIVE' } }),
    prisma.assessmentSubmission.count({ where: { status: 'PENDING' } }),
    prisma.user.findMany({ where: { createdAt: { gte: sixWeeksAgo } }, select: { createdAt: true } }),
    prisma.topic.findMany({
      where: { status: 'PUBLISHED' },
      orderBy: { updatedAt: 'desc' },
      take: 5,
      select: { name: true, updatedAt: true },
    }),
    prisma.user.findMany({
      orderBy: { createdAt: 'desc' },
      take: 5,
      select: { name: true, role: true, createdAt: true },
    }),
    getPlatformSettings(),
  ]);

  const freeCount = Math.max(0, teachers - premiumCount);
  const mrr = premiumCount * settings.premiumPriceUsd;

  const now = Date.now();
  const signups = Array.from({ length: 6 }, () => 0);
  for (const u of recentSignups) {
    const weekIndex = 5 - Math.min(5, Math.floor((now - u.createdAt.getTime()) / WEEK_MS));
    signups[weekIndex]++;
  }

  const activity = [
    ...recentPublishedTopics.map((t) => ({
      type: 'PUBLISH' as const,
      message: `"${t.name}" published`,
      at: t.updatedAt,
    })),
    ...recentUsers.map((u) => ({
      type: 'SIGNUP' as const,
      message: `New ${u.role.toLowerCase()} signup: ${u.name}`,
      at: u.createdAt,
    })),
    ...(pendingSubmissions > 0
      ? [
          {
            type: 'FLAGGED' as const,
            message: `${pendingSubmissions} submission${pendingSubmissions === 1 ? '' : 's'} awaiting review`,
            at: new Date(),
          },
        ]
      : []),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 5);

  res.json({ teachers, students, activeClasses, publishedTopics, mrr, freeCount, premiumCount, signups, activity });
});

adminRouter.get('/teachers', async (req, res) => {
  const search = String(req.query.search ?? '').trim();

  const [total, teachers] = await Promise.all([
    prisma.user.count({ where: { role: 'TEACHER' } }),
    prisma.user.findMany({
      where: {
        role: 'TEACHER',
        ...(search ? { name: { contains: search, mode: 'insensitive' as const } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
      include: {
        subscription: true,
        classes: {
          select: { enrollments: { where: { status: 'ACTIVE' }, select: { studentId: true } } },
        },
      },
    }),
  ]);

  res.json({
    total,
    teachers: teachers.map((t) => {
      const studentIds = new Set<string>();
      for (const c of t.classes) for (const e of c.enrollments) studentIds.add(e.studentId);
      const subStatus = t.subscription?.status ?? 'ACTIVE';
      return {
        id: t.id,
        name: t.name,
        email: t.email,
        plan: t.subscription?.tier ?? 'FREE',
        classCount: t.classes.length,
        studentCount: studentIds.size,
        status: subStatus === 'PAST_DUE' ? 'PAYMENT_FAILED' : subStatus === 'CANCELED' ? 'CANCELED' : 'ACTIVE',
      };
    }),
  });
});

adminRouter.get('/students', async (req, res) => {
  const search = String(req.query.search ?? '').trim();

  const [total, enrollments] = await Promise.all([
    prisma.enrollment.count(),
    prisma.enrollment.findMany({
      where: search ? { student: { name: { contains: search, mode: 'insensitive' as const } } } : {},
      orderBy: { enrolledAt: 'desc' },
      take: 200,
      include: {
        student: { select: { id: true, name: true } },
        classRoom: { select: { name: true, teacher: { select: { name: true } } } },
      },
    }),
  ]);

  res.json({
    total,
    students: enrollments.map((e) => ({
      id: e.id,
      studentId: e.student.id,
      name: e.student.name,
      teacherName: e.classRoom.teacher.name,
      className: e.classRoom.name,
      enrolledAt: e.enrolledAt,
      status: e.status === 'ACTIVE' ? 'ACTIVE' : 'INACTIVE',
    })),
  });
});

adminRouter.get('/certificates', async (req, res) => {
  const search = String(req.query.search ?? '').trim();

  const [total, certificates] = await Promise.all([
    prisma.certificate.count(),
    prisma.certificate.findMany({
      where: search
        ? {
            OR: [
              { student: { name: { contains: search, mode: 'insensitive' as const } } },
              { code: { contains: search, mode: 'insensitive' as const } },
            ],
          }
        : {},
      orderBy: { issuedAt: 'desc' },
      take: 200,
      include: {
        student: { select: { id: true, name: true } },
        topic: { select: { name: true } },
      },
    }),
  ]);

  res.json({
    total,
    certificates: certificates.map((c) => ({
      id: c.id,
      studentId: c.student.id,
      studentName: c.student.name,
      courseName: c.topic.name,
      issuedAt: c.issuedAt,
      code: c.code,
      status: c.status,
    })),
  });
});

adminRouter.patch('/certificates/:id/status', async (req, res) => {
  const status = req.body?.status as 'ACTIVE' | 'REVOKED' | undefined;
  if (!status || !['ACTIVE', 'REVOKED'].includes(status)) {
    return res.status(400).json({ error: 'status must be ACTIVE or REVOKED' });
  }
  const certificate = await prisma.certificate.update({ where: { id: String(req.params.id) }, data: { status } });
  res.json(certificate);
});

adminRouter.get('/settings', async (_req, res) => {
  const settings = await getPlatformSettings();
  res.json({
    ...settings,
    integrations: {
      github: Boolean(env.github.clientId),
      google: Boolean(env.google.clientId),
      stripe: Boolean(env.stripe.secretKey),
      anthropic: Boolean(env.anthropicApiKey),
    },
  });
});

adminRouter.put('/settings', async (req, res) => {
  const {
    defaultPassingScore,
    retryCooldownHours,
    maxClassSize,
    freeTierClassLimit,
    premiumPriceUsd,
    annualDiscountPct,
    supportedLanguages,
    maintenanceMode,
  } = req.body;
  const settings = await prisma.platformSettings.upsert({
    where: { id: 'singleton' },
    update: {
      defaultPassingScore,
      retryCooldownHours,
      maxClassSize,
      freeTierClassLimit,
      premiumPriceUsd,
      annualDiscountPct,
      supportedLanguages,
      maintenanceMode,
    },
    create: {
      id: 'singleton',
      defaultPassingScore,
      retryCooldownHours,
      maxClassSize,
      freeTierClassLimit,
      premiumPriceUsd,
      annualDiscountPct,
      supportedLanguages,
      maintenanceMode,
    },
  });
  res.json(settings);
});

adminRouter.get('/users', async (req, res) => {
  const role = req.query.role as 'STUDENT' | 'TEACHER' | 'ADMIN' | undefined;
  res.json(await prisma.user.findMany({ where: role ? { role } : {}, orderBy: { createdAt: 'desc' }, take: 200 }));
});

adminRouter.patch('/users/:id/role', async (req, res) => {
  const role = req.body?.role as 'STUDENT' | 'TEACHER' | 'ADMIN' | undefined;
  if (!role || !['STUDENT', 'TEACHER', 'ADMIN'].includes(role)) {
    return res.status(400).json({ error: 'role must be STUDENT, TEACHER, or ADMIN' });
  }
  const user = await prisma.user.update({ where: { id: String(req.params.id) }, data: { role } });
  res.json(user);
});
