import { Router } from 'express';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { evaluateAndAwardBadges } from '../badges.js';

export const challengesRouter = Router();

// ---------- Admin catalog management ----------

challengesRouter.get('/', requireAuth, async (req, res) => {
  const challenges = await prisma.challenge.findMany({
    orderBy: [{ difficulty: 'asc' }, { order: 'asc' }],
    include: { testCases: { orderBy: { order: 'asc' } } },
  });
  if (req.user!.role !== 'STUDENT') return res.json(challenges);

  // Students get their attempt status merged in, never the solution code or unrevealed hint text —
  // hints are handed out one at a time via POST /:id/hint so "progressive" actually means something.
  // Test cases ARE shown (self-check tool, not a hidden grading gate — challenges are self-marked).
  const attempts = await prisma.challengeAttempt.findMany({ where: { studentId: req.user!.id } });
  const byId = new Map(attempts.map((a) => [a.challengeId, a]));
  res.json(
    challenges.map(({ solutionCode, hints, ...c }) => ({
      ...c,
      hintsAvailable: hints.length,
      completed: byId.get(c.id)?.completed ?? false,
      hintsUsed: byId.get(c.id)?.hintsUsed ?? 0,
    })),
  );
});

challengesRouter.get('/:id', requireAuth, async (req, res) => {
  const challenge = await prisma.challenge.findUnique({
    where: { id: String(req.params.id) },
    include: { testCases: { orderBy: { order: 'asc' } } },
  });
  if (!challenge) return res.status(404).json({ error: 'Challenge not found' });
  if (req.user!.role !== 'STUDENT') return res.json(challenge);

  const attempt = await prisma.challengeAttempt.findUnique({
    where: { studentId_challengeId: { studentId: req.user!.id, challengeId: challenge.id } },
  });
  const { solutionCode, hints, ...c } = challenge;
  res.json({
    ...c,
    hintsAvailable: hints.length,
    completed: attempt?.completed ?? false,
    hintsUsed: attempt?.hintsUsed ?? 0,
  });
});

challengesRouter.post('/', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const { title, description, difficulty, language, starterCode, solutionCode, hints } = req.body;
  if (!title?.trim()) return res.status(400).json({ error: 'Title is required' });
  const challenge = await prisma.challenge.create({
    data: {
      title: title.trim(),
      description: description ?? '',
      difficulty: difficulty ?? 'BEGINNER',
      language: language ?? 'python',
      starterCode: starterCode ?? '',
      solutionCode: solutionCode ?? null,
      hints: hints ?? [],
    },
    include: { testCases: true },
  });
  res.status(201).json(challenge);
});

challengesRouter.patch('/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const { title, description, difficulty, language, starterCode, solutionCode, hints, order } = req.body;
  const challenge = await prisma.challenge.update({
    where: { id: String(req.params.id) },
    data: { title, description, difficulty, language, starterCode, solutionCode, hints, order },
    include: { testCases: { orderBy: { order: 'asc' } } },
  });
  res.json(challenge);
});

challengesRouter.delete('/:id', requireAuth, requireRole('ADMIN'), async (req, res) => {
  await prisma.challenge.delete({ where: { id: String(req.params.id) } });
  res.json({ ok: true });
});

// ---------- Test cases (admin-authored, students self-check against them) ----------

challengesRouter.post('/:id/test-cases', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const challengeId = String(req.params.id);
  const { stdin, expectedOutput } = req.body;
  const maxOrder = await prisma.challengeTestCase.aggregate({ where: { challengeId }, _max: { order: true } });
  res.status(201).json(
    await prisma.challengeTestCase.create({
      data: { challengeId, stdin: stdin ?? '', expectedOutput: expectedOutput ?? '', order: (maxOrder._max.order ?? -1) + 1 },
    }),
  );
});

challengesRouter.patch('/test-cases/:testCaseId', requireAuth, requireRole('ADMIN'), async (req, res) => {
  const { stdin, expectedOutput } = req.body;
  res.json(
    await prisma.challengeTestCase.update({
      where: { id: String(req.params.testCaseId) },
      data: { stdin, expectedOutput },
    }),
  );
});

challengesRouter.delete('/test-cases/:testCaseId', requireAuth, requireRole('ADMIN'), async (req, res) => {
  await prisma.challengeTestCase.delete({ where: { id: String(req.params.testCaseId) } });
  res.json({ ok: true });
});

// ---------- Student attempts ----------

challengesRouter.post('/:id/start', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const challenge = await prisma.challenge.findUnique({ where: { id: String(req.params.id) } });
  if (!challenge) return res.status(404).json({ error: 'Challenge not found' });

  await prisma.challengeAttempt.upsert({
    where: { studentId_challengeId: { studentId: req.user!.id, challengeId: challenge.id } },
    update: {},
    create: { studentId: req.user!.id, challengeId: challenge.id },
  });

  const project = await prisma.practiceProject.create({
    data: {
      studentId: req.user!.id,
      title: challenge.title,
      description: challenge.description,
      language: challenge.language,
      challengeId: challenge.id,
    },
  });
  await prisma.projectVersion.create({
    data: { projectId: project.id, versionNumber: 1, code: challenge.starterCode, message: 'Starter code' },
  });
  await evaluateAndAwardBadges(req.user!.id);
  res.status(201).json(project);
});

challengesRouter.post('/:id/hint', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const challenge = await prisma.challenge.findUnique({ where: { id: String(req.params.id) } });
  if (!challenge) return res.status(404).json({ error: 'Challenge not found' });

  const attempt = await prisma.challengeAttempt.upsert({
    where: { studentId_challengeId: { studentId: req.user!.id, challengeId: challenge.id } },
    update: {},
    create: { studentId: req.user!.id, challengeId: challenge.id },
  });
  if (attempt.hintsUsed >= challenge.hints.length) {
    return res.json({ hint: null, hintsUsed: attempt.hintsUsed, hintsAvailable: challenge.hints.length });
  }
  const updated = await prisma.challengeAttempt.update({
    where: { id: attempt.id },
    data: { hintsUsed: attempt.hintsUsed + 1 },
  });
  res.json({
    hint: challenge.hints[updated.hintsUsed - 1],
    hintsUsed: updated.hintsUsed,
    hintsAvailable: challenge.hints.length,
  });
});

challengesRouter.post('/:id/complete', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const challenge = await prisma.challenge.findUnique({ where: { id: String(req.params.id) } });
  if (!challenge) return res.status(404).json({ error: 'Challenge not found' });

  const attempt = await prisma.challengeAttempt.upsert({
    where: { studentId_challengeId: { studentId: req.user!.id, challengeId: challenge.id } },
    update: { completed: true, completedAt: new Date() },
    create: { studentId: req.user!.id, challengeId: challenge.id, completed: true, completedAt: new Date() },
  });
  await evaluateAndAwardBadges(req.user!.id);
  res.json(attempt);
});

challengesRouter.get('/:id/solution', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const attempt = await prisma.challengeAttempt.findUnique({
    where: { studentId_challengeId: { studentId: req.user!.id, challengeId: String(req.params.id) } },
  });
  if (!attempt?.completed) return res.status(403).json({ error: 'Complete the challenge to view the solution' });
  const challenge = await prisma.challenge.findUnique({ where: { id: String(req.params.id) } });
  res.json({ solutionCode: challenge?.solutionCode ?? null });
});
