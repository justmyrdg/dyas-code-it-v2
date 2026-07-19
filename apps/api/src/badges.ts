import { prisma } from './prisma.js';

/** Static catalog, seeded on first use — small enough not to need an admin editor yet. */
export const BADGE_CATALOG: {
  key: string;
  name: string;
  description: string;
  icon: string;
  criteria: 'LESSONS_COMPLETED' | 'ASSESSMENTS_PASSED' | 'STREAK_DAYS' | 'PROJECTS_CREATED' | 'CHALLENGES_COMPLETED';
  threshold: number;
}[] = [
  { key: 'first-lesson', name: 'First Steps', description: 'Complete your first lesson', icon: 'check', criteria: 'LESSONS_COMPLETED', threshold: 1 },
  { key: 'lessons-10', name: 'Getting the Hang of It', description: 'Complete 10 lessons', icon: 'book', criteria: 'LESSONS_COMPLETED', threshold: 10 },
  { key: 'lessons-50', name: 'Dedicated Learner', description: 'Complete 50 lessons', icon: 'book', criteria: 'LESSONS_COMPLETED', threshold: 50 },
  { key: 'first-assessment', name: 'Assessed', description: 'Pass your first chapter assessment', icon: 'certificate', criteria: 'ASSESSMENTS_PASSED', threshold: 1 },
  { key: 'assessments-10', name: 'Chapter Champion', description: 'Pass 10 chapter assessments', icon: 'certificate', criteria: 'ASSESSMENTS_PASSED', threshold: 10 },
  { key: 'streak-3', name: 'Warming Up', description: 'Learn 3 days in a row', icon: 'bolt', criteria: 'STREAK_DAYS', threshold: 3 },
  { key: 'streak-7', name: 'On a Roll', description: 'Learn 7 days in a row', icon: 'bolt', criteria: 'STREAK_DAYS', threshold: 7 },
  { key: 'streak-30', name: 'Unstoppable', description: 'Learn 30 days in a row', icon: 'bolt', criteria: 'STREAK_DAYS', threshold: 30 },
  { key: 'first-project', name: 'Builder', description: 'Create your first practice project', icon: 'code', criteria: 'PROJECTS_CREATED', threshold: 1 },
  { key: 'projects-5', name: 'Prolific Builder', description: 'Create 5 practice projects', icon: 'code', criteria: 'PROJECTS_CREATED', threshold: 5 },
  { key: 'first-challenge', name: 'Challenger', description: 'Complete your first guided challenge', icon: 'trophy', criteria: 'CHALLENGES_COMPLETED', threshold: 1 },
  { key: 'challenges-5', name: 'Challenge Seeker', description: 'Complete 5 guided challenges', icon: 'trophy', criteria: 'CHALLENGES_COMPLETED', threshold: 5 },
];

export async function ensureBadgeCatalogSeeded(): Promise<void> {
  for (const b of BADGE_CATALOG) {
    await prisma.badge.upsert({
      where: { key: b.key },
      update: { name: b.name, description: b.description, icon: b.icon, criteria: b.criteria, threshold: b.threshold },
      create: b,
    });
  }
}

async function computeStudentStats(studentId: string) {
  const [lessonsCompleted, assessmentsPassedRaw, projectsCreated, challengesCompleted, recentProgress] = await Promise.all([
    prisma.lessonProgress.count({ where: { studentId, completed: true } }),
    prisma.assessmentSubmission.findMany({
      where: { studentId, status: 'PASSED' },
      distinct: ['assessmentId'],
      select: { assessmentId: true },
    }),
    prisma.practiceProject.count({ where: { studentId } }),
    prisma.challengeAttempt.count({ where: { studentId, completed: true } }),
    prisma.lessonProgress.findMany({
      where: { studentId },
      orderBy: { lastAccessedAt: 'desc' },
      select: { lastAccessedAt: true },
      take: 400,
    }),
  ]);

  const activeDays = new Set(recentProgress.map((p) => p.lastAccessedAt.toISOString().slice(0, 10)));
  const toKey = (d: Date) => d.toISOString().slice(0, 10);
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  let streakDays = 0;
  if (!activeDays.has(toKey(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (activeDays.has(toKey(cursor))) {
    streakDays++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    LESSONS_COMPLETED: lessonsCompleted,
    ASSESSMENTS_PASSED: assessmentsPassedRaw.length,
    STREAK_DAYS: streakDays,
    PROJECTS_CREATED: projectsCreated,
    CHALLENGES_COMPLETED: challengesCompleted,
  };
}

/** Call after any student action that could unlock a badge. Idempotent — re-checks all criteria and awards anything newly met. */
export async function evaluateAndAwardBadges(studentId: string): Promise<void> {
  await ensureBadgeCatalogSeeded();
  const [catalog, earned, stats] = await Promise.all([
    prisma.badge.findMany(),
    prisma.studentBadge.findMany({ where: { studentId }, select: { badgeId: true } }),
    computeStudentStats(studentId),
  ]);
  const earnedIds = new Set(earned.map((e) => e.badgeId));
  const toAward = catalog.filter((b) => !earnedIds.has(b.id) && stats[b.criteria] >= b.threshold);
  if (toAward.length === 0) return;
  await prisma.studentBadge.createMany({
    data: toAward.map((b) => ({ studentId, badgeId: b.id })),
    skipDuplicates: true,
  });
}
