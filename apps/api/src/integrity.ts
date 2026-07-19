import { prisma } from './prisma.js';

/** Whitespace/punctuation-insensitive token set, so reformatting alone doesn't hide a copy. */
function tokenize(code: string): Set<string> {
  return new Set(
    code
      .toLowerCase()
      .split(/[^a-z0-9_]+/i)
      .filter((t) => t.length > 1),
  );
}

function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const t of a) if (b.has(t)) intersection++;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

/**
 * Compares one student's CODE-question answer against every other student's answer to the same
 * question across submissions of the same assessment. Simple token-overlap similarity — not a
 * real MOSS/JPlag structural comparison, but enough to flag near-identical copies for review.
 */
export async function checkSubmissionForSimilarity(
  assessmentId: string,
  studentId: string,
  answers: { questionId: string; answer: string }[],
  codeQuestionIds: Set<string>,
): Promise<{ similarityScore: number; flagged: boolean }> {
  const candidates = answers.filter((a) => codeQuestionIds.has(a.questionId) && a.answer.trim().length > 20);
  if (candidates.length === 0) return { similarityScore: 0, flagged: false };

  const otherSubmissions = await prisma.assessmentSubmission.findMany({
    where: { assessmentId, studentId: { not: studentId } },
    select: { answers: true },
    orderBy: { submittedAt: 'desc' },
    take: 200,
  });

  let maxSimilarity = 0;
  for (const candidate of candidates) {
    const candidateTokens = tokenize(candidate.answer);
    for (const other of otherSubmissions) {
      const otherAnswers = other.answers as { questionId: string; answer: string }[];
      const match = otherAnswers.find((a) => a.questionId === candidate.questionId);
      if (!match) continue;
      const sim = jaccardSimilarity(candidateTokens, tokenize(match.answer));
      if (sim > maxSimilarity) maxSimilarity = sim;
    }
  }

  const similarityScore = Math.round(maxSimilarity * 100);
  return { similarityScore, flagged: similarityScore >= 75 };
}

const VALID_EVENT_TYPES = new Set(['FOCUS_LOST', 'LARGE_PASTE']);

export async function recordIntegrityEvents(
  submissionId: string,
  events: { type: string; detail?: string }[] | undefined,
): Promise<void> {
  if (!events?.length) return;
  const rows = events.filter((e) => VALID_EVENT_TYPES.has(e.type)).slice(0, 100);
  if (rows.length === 0) return;
  await prisma.assessmentIntegrityEvent.createMany({
    data: rows.map((e) => ({ submissionId, type: e.type as 'FOCUS_LOST' | 'LARGE_PASTE', detail: e.detail ?? '' })),
  });
}
