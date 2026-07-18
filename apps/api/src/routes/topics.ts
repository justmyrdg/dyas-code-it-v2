import { Router } from 'express';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { getPlatformSettings } from '../settings.js';

export const topicsRouter = Router();

// Published topics — any signed-in user (teachers browse to create classes)
topicsRouter.get('/', requireAuth, async (req, res) => {
  const where = req.user!.role === 'ADMIN' ? {} : { status: 'PUBLISHED' as const };
  const topics = await prisma.topic.findMany({
    where,
    orderBy: { createdAt: 'asc' },
    include: { chapters: { select: { id: true, _count: { select: { lessons: true } } } } },
  });
  res.json(
    topics.map((t) => ({
      ...t,
      chapters: undefined,
      chapterCount: t.chapters.length,
      lessonCount: t.chapters.reduce((n, c) => n + c._count.lessons, 0),
    })),
  );
});

// Full topic tree (chapters -> lessons -> examples/activities/assessment)
topicsRouter.get('/:id', requireAuth, async (req, res) => {
  const topic = await prisma.topic.findUnique({
    where: { id: String(req.params.id) },
    include: {
      chapters: {
        orderBy: { order: 'asc' },
        include: {
          assessment: true,
          lessons: {
            orderBy: { order: 'asc' },
            include: {
              codeExamples: { orderBy: { order: 'asc' } },
              activities: { orderBy: { order: 'asc' } },
            },
          },
        },
      },
      _count: { select: { classes: true } },
    },
  });
  if (!topic) return res.status(404).json({ error: 'Topic not found' });
  // Hide activity answers from students
  if (req.user!.role === 'STUDENT') {
    for (const ch of topic.chapters) {
      for (const l of ch.lessons) {
        for (const a of l.activities) (a as { answer: string }).answer = '';
      }
      if (ch.assessment) {
        const qs = ch.assessment.questions as { answer?: string | null }[];
        for (const q of qs) q.answer = null;
      }
    }
  }
  res.json({ ...topic, classCount: topic._count.classes, _count: undefined });
});

// ---------- Admin CRUD ----------

const admin = requireRole('ADMIN');

topicsRouter.post('/', admin, async (req, res) => {
  const { name, description, language } = req.body;
  const topic = await prisma.topic.create({ data: { name, description: description ?? '', language: language ?? 'python' } });
  res.status(201).json(topic);
});

topicsRouter.patch('/:id', admin, async (req, res) => {
  const { name, description, language, status } = req.body;
  const topic = await prisma.topic.update({
    where: { id: String(req.params.id) },
    data: { name, description, language, status },
  });
  res.json(topic);
});

topicsRouter.delete('/:id', admin, async (req, res) => {
  const classCount = await prisma.classRoom.count({ where: { topicId: String(req.params.id) } });
  if (classCount > 0) {
    return res.status(409).json({
      error: `Cannot delete — ${classCount} class${classCount === 1 ? '' : 'es'} ${classCount === 1 ? 'is' : 'are'} built on this topic. Archive it instead.`,
    });
  }
  await prisma.topic.delete({ where: { id: String(req.params.id) } });
  res.json({ ok: true });
});

// Chapters
topicsRouter.post('/:id/chapters', admin, async (req, res) => {
  const { title, description, order } = req.body;
  const chapter = await prisma.chapter.create({
    data: { topicId: String(req.params.id), title, description: description ?? '', order: order ?? 0 },
  });
  res.status(201).json(chapter);
});

topicsRouter.patch('/chapters/:chapterId', admin, async (req, res) => {
  const { title, description, order } = req.body;
  res.json(await prisma.chapter.update({ where: { id: String(req.params.chapterId) }, data: { title, description, order } }));
});

topicsRouter.delete('/chapters/:chapterId', admin, async (req, res) => {
  await prisma.chapter.delete({ where: { id: String(req.params.chapterId) } });
  res.json({ ok: true });
});

// Lessons
topicsRouter.post('/chapters/:chapterId/lessons', admin, async (req, res) => {
  const { title, content, order, objectives } = req.body;
  const lesson = await prisma.lesson.create({
    data: {
      chapterId: String(req.params.chapterId),
      title,
      content: content ?? '',
      order: order ?? 0,
      objectives: objectives ?? [],
    },
  });
  res.status(201).json(lesson);
});

topicsRouter.patch('/lessons/:lessonId', admin, async (req, res) => {
  const { title, content, status, order, objectives } = req.body;
  res.json(
    await prisma.lesson.update({
      where: { id: String(req.params.lessonId) },
      data: { title, content, status, order, objectives },
    }),
  );
});

topicsRouter.delete('/lessons/:lessonId', admin, async (req, res) => {
  await prisma.lesson.delete({ where: { id: String(req.params.lessonId) } });
  res.json({ ok: true });
});

// Code examples
topicsRouter.post('/lessons/:lessonId/examples', admin, async (req, res) => {
  const { language, code, description, expectedOutput, order } = req.body;
  res.status(201).json(
    await prisma.codeExample.create({
      data: {
        lessonId: String(req.params.lessonId),
        language: language ?? 'python',
        code: code ?? '',
        description: description ?? '',
        expectedOutput: expectedOutput ?? '',
        order: order ?? 0,
      },
    }),
  );
});

topicsRouter.patch('/examples/:exampleId', admin, async (req, res) => {
  const { language, code, description, expectedOutput, order } = req.body;
  res.json(
    await prisma.codeExample.update({
      where: { id: String(req.params.exampleId) },
      data: { language, code, description, expectedOutput, order },
    }),
  );
});

topicsRouter.delete('/examples/:exampleId', admin, async (req, res) => {
  await prisma.codeExample.delete({ where: { id: String(req.params.exampleId) } });
  res.json({ ok: true });
});

// Mini-activities
topicsRouter.post('/lessons/:lessonId/activities', admin, async (req, res) => {
  const { type, question, options, answer, starterCode, language, difficulty, order } = req.body;
  res.status(201).json(
    await prisma.miniActivity.create({
      data: {
        lessonId: String(req.params.lessonId),
        type: type ?? 'QUIZ',
        question,
        options: options ?? [],
        answer: answer ?? '',
        starterCode,
        language,
        difficulty: difficulty ?? 'BEGINNER',
        order: order ?? 0,
      },
    }),
  );
});

topicsRouter.patch('/activities/:activityId', admin, async (req, res) => {
  const { type, question, options, answer, starterCode, language, difficulty, order } = req.body;
  res.json(
    await prisma.miniActivity.update({
      where: { id: String(req.params.activityId) },
      data: { type, question, options, answer, starterCode, language, difficulty, order },
    }),
  );
});

topicsRouter.delete('/activities/:activityId', admin, async (req, res) => {
  await prisma.miniActivity.delete({ where: { id: String(req.params.activityId) } });
  res.json({ ok: true });
});

// Chapter assessments
topicsRouter.put('/chapters/:chapterId/assessment', admin, async (req, res) => {
  const { title, passingScore, retryCooldownHours, timeLimitMinutes, questions } = req.body;
  const settings = await getPlatformSettings();
  const assessment = await prisma.chapterAssessment.upsert({
    where: { chapterId: String(req.params.chapterId) },
    update: { title, passingScore, retryCooldownHours, timeLimitMinutes, questions },
    create: {
      chapterId: String(req.params.chapterId),
      title: title ?? 'Chapter assessment',
      passingScore: passingScore ?? settings.defaultPassingScore,
      retryCooldownHours: retryCooldownHours ?? settings.retryCooldownHours,
      timeLimitMinutes: timeLimitMinutes ?? 30,
      questions: questions ?? [],
    },
  });
  res.json(assessment);
});
