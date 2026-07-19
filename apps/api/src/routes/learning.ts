import { Router } from 'express';
import { ASSESSMENT_PASSING_SCORE_DEFAULT } from '@dyascodeit/shared';
import { prisma } from '../prisma.js';
import { requireAuth, requireRole } from '../auth/jwt.js';
import { signCertificate, verifyCertificateSignature, certificateQrDataUrl } from '../certificates.js';
import { evaluateAndAwardBadges, ensureBadgeCatalogSeeded } from '../badges.js';
import { checkSubmissionForSimilarity, recordIntegrityEvents } from '../integrity.js';
import { runCode } from './execute.js';

export const learningRouter = Router();

// ---------- Dashboard summary ----------

function computeStreakDays(activeDays: Set<string>): number {
  const toKey = (d: Date) => d.toISOString().slice(0, 10);
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!activeDays.has(toKey(cursor))) {
    // Today has no activity yet — the streak is still "alive" if it ended yesterday.
    cursor.setDate(cursor.getDate() - 1);
    if (!activeDays.has(toKey(cursor))) return 0;
  }
  let streak = 0;
  while (activeDays.has(toKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

learningRouter.get('/dashboard', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const studentId = req.user!.id;

  const enrollments = await prisma.enrollment.findMany({
    where: { studentId },
    include: { classRoom: { include: { topic: true, teacher: true } } },
    orderBy: { enrolledAt: 'desc' },
  });

  const classes = await Promise.all(
    enrollments.map(async (e) => {
      const topicId = e.classRoom.topicId;
      const [totalLessons, completedCount] = await Promise.all([
        prisma.lesson.count({ where: { chapter: { topicId } } }),
        prisma.lessonProgress.count({ where: { studentId, classId: e.classId, completed: true } }),
      ]);
      return {
        enrollmentId: e.id,
        classId: e.classId,
        name: e.classRoom.name,
        code: e.classRoom.code,
        teacherName: e.classRoom.teacher.name,
        topicName: e.classRoom.topic.name,
        totalLessons,
        completedCount,
        progressPct: totalLessons ? Math.round((completedCount / totalLessons) * 100) : 0,
      };
    }),
  );

  const lessonsDone = classes.reduce((n, c) => n + c.completedCount, 0);
  const lessonsTotal = classes.reduce((n, c) => n + c.totalLessons, 0);

  const scoredSubmissions = await prisma.assessmentSubmission.findMany({
    where: { studentId, score: { not: null } },
    orderBy: { submittedAt: 'desc' },
    select: { assessmentId: true, score: true, status: true },
  });
  const latestByAssessment = new Map<string, { score: number; status: string }>();
  for (const s of scoredSubmissions) {
    if (!latestByAssessment.has(s.assessmentId)) latestByAssessment.set(s.assessmentId, { score: s.score!, status: s.status });
  }
  const latestScores = [...latestByAssessment.values()];
  const avgScorePct = latestScores.length
    ? Math.round(latestScores.reduce((sum, v) => sum + v.score, 0) / latestScores.length)
    : null;
  const badges = await prisma.studentBadge.count({ where: { studentId } });
  const recentBadges = await prisma.studentBadge.findMany({
    where: { studentId },
    include: { badge: true },
    orderBy: { earnedAt: 'desc' },
    take: 6,
  });

  const recentProgress = await prisma.lessonProgress.findMany({
    where: { studentId },
    orderBy: { lastAccessedAt: 'desc' },
    select: { lastAccessedAt: true },
    take: 200,
  });
  const activeDays = new Set(recentProgress.map((p) => p.lastAccessedAt.toISOString().slice(0, 10)));
  const streakDays = computeStreakDays(activeDays);

  let continueLesson: {
    classId: string;
    lessonId: string;
    lessonTitle: string;
    chapterTitle: string;
    topicName: string;
    className: string;
  } | null = null;

  const inProgress = await prisma.lessonProgress.findFirst({
    where: { studentId, completed: false },
    orderBy: { lastAccessedAt: 'desc' },
    include: { lesson: { include: { chapter: { include: { topic: true } } } }, classRoom: true },
  });
  if (inProgress) {
    continueLesson = {
      classId: inProgress.classId,
      lessonId: inProgress.lessonId,
      lessonTitle: inProgress.lesson.title,
      chapterTitle: inProgress.lesson.chapter.title,
      topicName: inProgress.lesson.chapter.topic.name,
      className: inProgress.classRoom.name,
    };
  } else if (enrollments.length > 0) {
    const primary = enrollments[0];
    const [lessons, completedIds] = await Promise.all([
      prisma.lesson.findMany({
        where: { chapter: { topicId: primary.classRoom.topicId } },
        orderBy: [{ chapter: { order: 'asc' } }, { order: 'asc' }],
        include: { chapter: true },
      }),
      prisma.lessonProgress
        .findMany({ where: { studentId, classId: primary.classId, completed: true }, select: { lessonId: true } })
        .then((rows) => new Set(rows.map((r) => r.lessonId))),
    ]);
    const next = lessons.find((l) => !completedIds.has(l.id));
    if (next) {
      continueLesson = {
        classId: primary.classId,
        lessonId: next.id,
        lessonTitle: next.title,
        chapterTitle: next.chapter.title,
        topicName: primary.classRoom.topic.name,
        className: primary.classRoom.name,
      };
    }
  }

  res.json({
    enrolledClasses: enrollments.length,
    lessonsDone,
    lessonsTotal,
    avgScorePct,
    badges,
    recentBadges: recentBadges.map((b) => ({ key: b.badge.key, name: b.badge.name, icon: b.badge.icon, earnedAt: b.earnedAt })),
    streakDays,
    continueLesson,
    classes,
  });
});

// ---------- Lesson progress ----------

learningRouter.post('/classes/:classId/lessons/:lessonId/complete', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const classId = String(req.params.classId);
  const lessonId = String(req.params.lessonId);
  const progress = await prisma.lessonProgress.upsert({
    where: { studentId_classId_lessonId: { studentId: req.user!.id, classId, lessonId } },
    update: { completed: true, lastAccessedAt: new Date() },
    create: { studentId: req.user!.id, classId, lessonId, completed: true },
  });
  await evaluateAndAwardBadges(req.user!.id);
  res.json(progress);
});

// ---------- Badges ----------

learningRouter.get('/badges', requireAuth, requireRole('STUDENT'), async (req, res) => {
  await ensureBadgeCatalogSeeded();
  const [catalog, earned] = await Promise.all([
    prisma.badge.findMany({ orderBy: { threshold: 'asc' } }),
    prisma.studentBadge.findMany({ where: { studentId: req.user!.id } }),
  ]);
  const earnedByBadgeId = new Map(earned.map((e) => [e.badgeId, e.earnedAt]));
  res.json(
    catalog.map((b) => ({
      ...b,
      earned: earnedByBadgeId.has(b.id),
      earnedAt: earnedByBadgeId.get(b.id) ?? null,
    })),
  );
});

learningRouter.get('/classes/:classId/progress', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const progress = await prisma.lessonProgress.findMany({
    where: { studentId: req.user!.id, classId: String(req.params.classId) },
  });
  res.json(progress);
});

/** Activity ids this student has answered correctly at least once in this class — used to gate sequential unlock. */
learningRouter.get('/classes/:classId/activity-progress', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const rows = await prisma.activitySubmission.findMany({
    where: { studentId: req.user!.id, classId: String(req.params.classId), correct: true },
    select: { activityId: true },
    distinct: ['activityId'],
  });
  res.json(rows.map((r) => r.activityId));
});

/** Assessment ids this student has passed in this class — used to gate sequential unlock into the next chapter. */
learningRouter.get('/classes/:classId/assessment-progress', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const rows = await prisma.assessmentSubmission.findMany({
    where: { studentId: req.user!.id, classId: String(req.params.classId), status: 'PASSED' },
    select: { assessmentId: true },
    distinct: ['assessmentId'],
  });
  res.json(rows.map((r) => r.assessmentId));
});

/** Where this student should land when opening the class: the first lesson they haven't completed. */
learningRouter.get('/classes/:classId/resume', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const classId = String(req.params.classId);
  const classRoom = await prisma.classRoom.findUnique({ where: { id: classId } });
  if (!classRoom) return res.status(404).json({ error: 'Class not found' });

  const [lessons, completed] = await Promise.all([
    prisma.lesson.findMany({
      where: { chapter: { topicId: classRoom.topicId } },
      orderBy: [{ chapter: { order: 'asc' } }, { order: 'asc' }],
      select: { id: true },
    }),
    prisma.lessonProgress
      .findMany({ where: { studentId: req.user!.id, classId, completed: true }, select: { lessonId: true } })
      .then((rows) => new Set(rows.map((r) => r.lessonId))),
  ]);

  const next = lessons.find((l) => !completed.has(l.id)) ?? lessons[0] ?? null;
  res.json({ lessonId: next?.id ?? null });
});

// ---------- Mini-activity submissions ----------

learningRouter.post('/activities/:activityId/submit', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const { classId, answer, code } = req.body as { classId: string; answer?: string; code?: string };
  const activity = await prisma.miniActivity.findUnique({
    where: { id: String(req.params.activityId) },
    include: { testCases: { orderBy: { order: 'asc' } } },
  });
  if (!activity) return res.status(404).json({ error: 'Activity not found' });

  const priorAttempts = await prisma.activitySubmission.count({
    where: { activityId: activity.id, studentId: req.user!.id, classId },
  });

  const isCodeType = activity.type === 'CODE_CHALLENGE' || activity.type === 'DEBUG';
  let correct: boolean;
  let testResults: { passed: boolean; stdout: string; stderr: string }[] | undefined;
  let storedAnswer: string;

  if (isCodeType) {
    storedAnswer = code ?? '';
    testResults = await Promise.all(
      activity.testCases.map(async (tc) => {
        try {
          const res = await runCode(activity.language ?? 'python', storedAnswer, tc.stdin);
          return { passed: res.exitCode === 0 && res.stdout.trim() === tc.expectedOutput.trim(), stdout: res.stdout, stderr: res.stderr };
        } catch {
          return { passed: false, stdout: '', stderr: 'Could not run code right now.' };
        }
      }),
    );
    correct = testResults.length > 0 && testResults.every((r) => r.passed);
  } else {
    storedAnswer = answer ?? '';
    correct = storedAnswer.trim().toLowerCase() === activity.answer.trim().toLowerCase();
  }

  await prisma.activitySubmission.create({
    data: { activityId: activity.id, studentId: req.user!.id, classId, attempt: priorAttempts + 1, answer: storedAnswer, correct },
  });
  if (correct) await evaluateAndAwardBadges(req.user!.id);
  res.json({
    correct,
    attempt: priorAttempts + 1,
    expected: !isCodeType && !correct ? activity.answer : undefined,
    testResults,
  });
});

// ---------- Chapter assessments ----------

learningRouter.get('/assessments/:assessmentId', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const assessment = await prisma.chapterAssessment.findUnique({ where: { id: String(req.params.assessmentId) } });
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

  const classId = String(req.query.classId ?? '');
  const submissions = await prisma.assessmentSubmission.findMany({
    where: { assessmentId: assessment.id, studentId: req.user!.id, classId },
    orderBy: { submittedAt: 'desc' },
  });
  const last = submissions[0];
  let lockedUntil: string | null = null;
  if (last && last.status !== 'PASSED') {
    const unlock = new Date(last.submittedAt.getTime() + assessment.retryCooldownHours * 3600 * 1000);
    if (unlock > new Date()) lockedUntil = unlock.toISOString();
  }
  const questions = (assessment.questions as { answer?: string | null }[]).map((q) => ({ ...q, answer: null }));
  res.json({
    assessment: { ...assessment, questions },
    attemptsUsed: submissions.length,
    lastScore: last?.score ?? null,
    lockedUntil,
  });
});

learningRouter.post('/assessments/:assessmentId/submit', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const { classId, answers, integrityEvents } = req.body as {
    classId: string;
    answers: { questionId: string; answer: string }[];
    integrityEvents?: { type: string; detail?: string }[];
  };
  const assessment = await prisma.chapterAssessment.findUnique({ where: { id: String(req.params.assessmentId) } });
  if (!assessment) return res.status(404).json({ error: 'Assessment not found' });

  const questions = assessment.questions as {
    id: string; kind: string; answer: string | null; points: number;
  }[];
  let earned = 0;
  let total = 0;
  let needsManualGrading = false;
  const graded = answers.map((a) => {
    const q = questions.find((x) => x.id === a.questionId);
    if (!q) return { ...a, score: null, feedback: null };
    total += q.points;
    if (q.answer == null) {
      needsManualGrading = true;
      return { ...a, score: null, feedback: null };
    }
    const correct = a.answer.trim().toLowerCase() === q.answer.trim().toLowerCase();
    const score = correct ? q.points : 0;
    earned += score;
    return { ...a, score, feedback: null };
  });

  const priorAttempts = await prisma.assessmentSubmission.count({
    where: { assessmentId: assessment.id, studentId: req.user!.id, classId },
  });
  const passing = assessment.passingScore ?? ASSESSMENT_PASSING_SCORE_DEFAULT;
  const pctScore = total > 0 ? Math.round((earned / total) * 100) : 0;
  const status = needsManualGrading ? 'PENDING' : pctScore >= passing ? 'PASSED' : 'FAILED';

  const codeQuestionIds = new Set(questions.filter((q) => q.kind === 'CODE').map((q) => q.id));
  const { similarityScore, flagged } = await checkSubmissionForSimilarity(
    assessment.id,
    req.user!.id,
    answers,
    codeQuestionIds,
  );

  const submission = await prisma.assessmentSubmission.create({
    data: {
      assessmentId: assessment.id,
      studentId: req.user!.id,
      classId,
      attempt: priorAttempts + 1,
      answers: graded,
      score: needsManualGrading ? null : pctScore,
      status,
      similarityScore: codeQuestionIds.size > 0 ? similarityScore : null,
      similarityFlag: flagged,
    },
  });
  await recordIntegrityEvents(submission.id, integrityEvents);
  if (status === 'PASSED') await evaluateAndAwardBadges(req.user!.id);
  res.status(201).json(submission);
});

// ---------- Teacher grading queue ----------

learningRouter.get('/classes/:classId/grading-queue', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const classRoom = await prisma.classRoom.findUnique({ where: { id: String(req.params.classId) } });
  if (!classRoom || classRoom.teacherId !== req.user!.id) return res.status(403).json({ error: 'Forbidden' });
  const submissions = await prisma.assessmentSubmission.findMany({
    where: { classId: String(req.params.classId), status: 'PENDING' },
    include: { student: true, assessment: true, integrityEvents: true },
    orderBy: { submittedAt: 'asc' },
  });
  res.json(submissions);
});

learningRouter.post('/assessment-submissions/:submissionId/grade', requireAuth, requireRole('TEACHER'), async (req, res) => {
  const { answers, feedback } = req.body as {
    answers: { questionId: string; score: number; feedback?: string }[];
    feedback?: string;
  };
  const submission = await prisma.assessmentSubmission.findUnique({ where: { id: String(req.params.submissionId) } });
  if (!submission) return res.status(404).json({ error: 'Submission not found' });
  const assessment = await prisma.chapterAssessment.findUnique({ where: { id: submission.assessmentId } });
  const questions = (assessment?.questions ?? []) as { id: string; points: number }[];
  const total = questions.reduce((n, q) => n + q.points, 0);

  const existingAnswers = submission.answers as { questionId: string; answer: string; score?: number | null }[];
  const merged = existingAnswers.map((a) => {
    const g = answers.find((x) => x.questionId === a.questionId);
    return g ? { ...a, score: g.score, feedback: g.feedback ?? null } : a;
  });
  const earned = merged.reduce((n, a) => n + (a.score ?? 0), 0);
  const pctScore = total > 0 ? Math.round((earned / total) * 100) : 0;
  const passing = assessment?.passingScore ?? ASSESSMENT_PASSING_SCORE_DEFAULT;

  const passed = pctScore >= passing;
  const updated = await prisma.assessmentSubmission.update({
    where: { id: submission.id },
    data: {
      answers: merged,
      score: pctScore,
      status: passed ? 'PASSED' : 'FAILED',
      feedback: feedback ?? null,
      gradedAt: new Date(),
    },
  });
  if (passed) await evaluateAndAwardBadges(submission.studentId);
  res.json(updated);
});

// ---------- Certificates ----------

learningRouter.get('/certificates/mine', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const certs = await prisma.certificate.findMany({
    where: { studentId: req.user!.id },
    include: { topic: true, classRoom: { include: { teacher: true } } },
    orderBy: { issuedAt: 'desc' },
  });
  const withQr = await Promise.all(
    certs.map(async (cert) => ({ ...cert, qrDataUrl: await certificateQrDataUrl(cert.code) })),
  );
  res.json(withQr);
});

learningRouter.post('/classes/:classId/certificate', requireAuth, requireRole('STUDENT'), async (req, res) => {
  const classRoom = await prisma.classRoom.findUnique({ where: { id: String(req.params.classId) } });
  if (!classRoom) return res.status(404).json({ error: 'Class not found' });

  const existing = await prisma.certificate.findUnique({
    where: { studentId_classId: { studentId: req.user!.id, classId: String(req.params.classId) } },
  });
  if (existing) {
    return res.json({ ...existing, qrDataUrl: await certificateQrDataUrl(existing.code) });
  }

  const code = `CERT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  const issuedAt = new Date();
  const verificationHash = signCertificate(req.user!.id, classRoom.id, code, issuedAt);
  const cert = await prisma.certificate.create({
    data: {
      studentId: req.user!.id,
      classId: classRoom.id,
      topicId: classRoom.topicId,
      code,
      verificationHash,
      issuedAt,
    },
  });
  res.status(201).json({ ...cert, qrDataUrl: await certificateQrDataUrl(cert.code) });
});

// Public verification — no auth required
export const certVerifyRouter = Router();
certVerifyRouter.get('/:code', async (req, res) => {
  const cert = await prisma.certificate.findUnique({
    where: { code: String(req.params.code) },
    include: { student: true, topic: true, classRoom: { include: { teacher: true } } },
  });
  if (!cert || cert.status !== 'ACTIVE') return res.json({ valid: false });

  const signatureValid = verifyCertificateSignature(
    cert.studentId,
    cert.classId,
    cert.code,
    cert.issuedAt,
    cert.verificationHash,
  );
  if (!signatureValid) return res.json({ valid: false, reason: 'signature-mismatch' });

  res.json({
    valid: true,
    studentName: cert.student.name,
    topicName: cert.topic.name,
    className: cert.classRoom.name,
    teacherName: cert.classRoom.teacher.name,
    issuedAt: cert.issuedAt,
  });
});
