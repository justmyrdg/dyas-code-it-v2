import { Router } from 'express';
import { CLASS_CODE_LENGTH } from '@dyascodeit/shared';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { getPlatformSettings } from '../settings.js';

export const classesRouter = Router();

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: CLASS_CODE_LENGTH }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

async function uniqueClassCode(): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const code = generateCode();
    const exists = await prisma.classRoom.findUnique({ where: { code } });
    if (!exists) return code;
  }
  throw new Error('Could not generate a unique class code');
}

// ---------- Teacher: classes ----------

classesRouter.get('/mine', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const classes = await prisma.classRoom.findMany({
    where: { teacherId: req.user!.id },
    include: { topic: true, _count: { select: { enrollments: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json(classes.map((c) => ({ ...c, studentCount: c._count.enrollments, _count: undefined })));
});

classesRouter.post('/', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const { topicId, name, schedule } = req.body as { topicId: string; name: string; schedule?: string };
  if (!topicId || !name?.trim()) return res.status(400).json({ error: 'topicId and name are required' });

  const sub = await prisma.teacherSubscription.findUnique({ where: { teacherId: req.user!.id } });
  if (!sub || sub.tier === 'FREE') {
    const [activeCount, settings] = await Promise.all([
      prisma.classRoom.count({ where: { teacherId: req.user!.id, active: true } }),
      getPlatformSettings(),
    ]);
    if (activeCount >= settings.freeTierClassLimit) {
      return res.status(402).json({ error: 'Free tier limit reached. Upgrade to Premium for unlimited classes.' });
    }
  }

  const code = await uniqueClassCode();
  const classRoom = await prisma.classRoom.create({
    data: { topicId, teacherId: req.user!.id, name: name.trim(), schedule, code },
    include: { topic: true },
  });
  res.status(201).json(classRoom);
});

classesRouter.get('/:id', requireAuth, async (req, res) => {
  const classRoom = await prisma.classRoom.findUnique({
    where: { id: String(req.params.id) },
    include: { topic: true, teacher: true },
  });
  if (!classRoom) return res.status(404).json({ error: 'Class not found' });
  res.json(classRoom);
});

classesRouter.get('/:id/roster', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const classRoom = await prisma.classRoom.findUnique({ where: { id: String(req.params.id) } });
  if (!classRoom || classRoom.teacherId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  const enrollments = await prisma.enrollment.findMany({
    where: { classId: String(req.params.id) },
    include: { student: true },
    orderBy: { enrolledAt: 'asc' },
  });
  const progress = await prisma.lessonProgress.groupBy({
    by: ['studentId'],
    where: { classId: String(req.params.id), completed: true },
    _count: { lessonId: true },
  });
  const totalLessons = await prisma.lesson.count({ where: { chapter: { topicId: classRoom.topicId } } });
  const progressMap = new Map(progress.map((p) => [p.studentId, p._count.lessonId]));
  res.json(
    enrollments.map((e) => ({
      ...e,
      progressPct: totalLessons ? Math.round(((progressMap.get(e.studentId) ?? 0) / totalLessons) * 100) : 0,
    })),
  );
});

/** Classmates for enrolled students — names/avatars only, no emails. */
classesRouter.get('/:id/classmates', requireAuth, async (req, res) => {
  const classId = String(req.params.id);
  const classRoom = await prisma.classRoom.findUnique({ where: { id: classId } });
  if (!classRoom) return res.status(404).json({ error: 'Class not found' });

  const isTeacher = classRoom.teacherId === req.user!.id;
  if (!isTeacher) {
    const enrolled = await prisma.enrollment.findUnique({
      where: { studentId_classId: { studentId: req.user!.id, classId } },
    });
    if (!enrolled) return res.status(403).json({ error: 'Forbidden' });
  }

  const enrollments = await prisma.enrollment.findMany({
    where: { classId },
    include: { student: { select: { id: true, name: true, avatarUrl: true } } },
    orderBy: { enrolledAt: 'asc' },
  });
  res.json(enrollments.map((e) => ({ id: e.student.id, name: e.student.name, avatarUrl: e.student.avatarUrl })));
});

classesRouter.get('/:id/analytics', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const classId = String(req.params.id);
  const classRoom = await prisma.classRoom.findUnique({ where: { id: classId } });
  if (!classRoom || classRoom.teacherId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });

  const [lessons, studentCount] = await Promise.all([
    prisma.lesson.findMany({
      where: { chapter: { topicId: classRoom.topicId } },
      orderBy: [{ chapter: { order: 'asc' } }, { order: 'asc' }],
      include: { chapter: true },
    }),
    prisma.enrollment.count({ where: { classId } }),
  ]);

  const perLesson = await Promise.all(
    lessons.map(async (l) => {
      const completedCount = await prisma.lessonProgress.count({ where: { classId, lessonId: l.id, completed: true } });
      return {
        lessonId: l.id,
        title: l.title,
        chapterTitle: l.chapter.title,
        completedCount,
        completionPct: studentCount ? Math.round((completedCount / studentCount) * 100) : 0,
      };
    }),
  );

  const activitySubs = await prisma.activitySubmission.groupBy({
    by: ['correct'],
    where: { classId },
    _count: { _all: true },
  });
  const activityCorrect = activitySubs.find((a) => a.correct)?._count._all ?? 0;
  const activityTotal = activitySubs.reduce((n, a) => n + a._count._all, 0);

  const assessmentSubs = await prisma.assessmentSubmission.findMany({
    where: { classId, status: { in: ['PASSED', 'FAILED'] } },
    select: { status: true, score: true },
  });
  const assessmentPassed = assessmentSubs.filter((s) => s.status === 'PASSED').length;
  const avgAssessmentScore = assessmentSubs.length
    ? Math.round(assessmentSubs.reduce((n, s) => n + (s.score ?? 0), 0) / assessmentSubs.length)
    : null;

  const since = new Date();
  since.setDate(since.getDate() - 13);
  const recentActivity = await prisma.lessonProgress.findMany({
    where: { classId, lastAccessedAt: { gte: since } },
    select: { lastAccessedAt: true, studentId: true },
  });
  const byDay = new Map<string, Set<string>>();
  for (let i = 0; i < 14; i++) {
    const d = new Date(since);
    d.setDate(d.getDate() + i);
    byDay.set(d.toISOString().slice(0, 10), new Set());
  }
  for (const p of recentActivity) {
    const key = p.lastAccessedAt.toISOString().slice(0, 10);
    byDay.get(key)?.add(p.studentId);
  }
  const engagement = [...byDay.entries()].map(([date, students]) => ({ date, activeStudents: students.size }));

  res.json({
    studentCount,
    perLesson,
    activitySuccessRate: activityTotal ? Math.round((activityCorrect / activityTotal) * 100) : null,
    activityTotal,
    assessmentPassRate: assessmentSubs.length ? Math.round((assessmentPassed / assessmentSubs.length) * 100) : null,
    avgAssessmentScore,
    engagement,
  });
});

classesRouter.patch('/:id', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const classRoom = await prisma.classRoom.findUnique({ where: { id: String(req.params.id) } });
  if (!classRoom || classRoom.teacherId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  const { name, schedule, active } = req.body;
  res.json(await prisma.classRoom.update({ where: { id: String(req.params.id) }, data: { name, schedule, active } }));
});

// ---------- Announcements ----------

classesRouter.get('/:id/announcements', requireAuth, async (req, res) => {
  res.json(
    await prisma.announcement.findMany({ where: { classId: String(req.params.id) }, orderBy: { createdAt: 'desc' } }),
  );
});

classesRouter.post('/:id/announcements', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const classRoom = await prisma.classRoom.findUnique({ where: { id: String(req.params.id) } });
  if (!classRoom || classRoom.teacherId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  const { title, body } = req.body;
  res.status(201).json(
    await prisma.announcement.create({ data: { classId: String(req.params.id), title, body: body ?? '' } }),
  );
});

// ---------- Student: enrollment ----------

export const enrollmentsRouter = Router();

enrollmentsRouter.get('/mine', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: req.user!.id },
    include: { classRoom: { include: { topic: true, teacher: true } } },
    orderBy: { enrolledAt: 'desc' },
  });
  res.json(enrollments);
});

enrollmentsRouter.post('/join', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const { code } = req.body as { code: string };
  if (!code) return res.status(400).json({ error: 'Class code is required' });
  const classRoom = await prisma.classRoom.findUnique({ where: { code: code.toUpperCase() } });
  if (!classRoom || !classRoom.active) return res.status(404).json({ error: 'Invalid or inactive class code' });

  const existing = await prisma.enrollment.findUnique({
    where: { studentId_classId: { studentId: req.user!.id, classId: classRoom.id } },
  });
  if (existing) return res.status(409).json({ error: 'Already enrolled in this class' });

  const [studentCount, settings] = await Promise.all([
    prisma.enrollment.count({ where: { classId: classRoom.id, status: 'ACTIVE' } }),
    getPlatformSettings(),
  ]);
  if (studentCount >= settings.maxClassSize) {
    return res.status(409).json({ error: `This class has reached its ${settings.maxClassSize}-student limit` });
  }

  const enrollment = await prisma.enrollment.create({
    data: { studentId: req.user!.id, classId: classRoom.id },
    include: { classRoom: { include: { topic: true } } },
  });
  res.status(201).json({ enrollment, classRoom });
});
