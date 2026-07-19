# Chapter-level mini-activities with sequential unlocking

## Problem

Today `MiniActivity` belongs to a `Lesson` (`MiniActivity.lessonId`), rendered nested inside the
lesson body. There's no locking at all — a student can jump to any lesson via Prev/Next regardless
of whether prior lessons/activities are done. Code-type activities (`CODE_CHALLENGE`, `DEBUG`) are
graded by a single free-text `answer` string, not by actually running the student's code.

## Goals

1. In the curriculum editor, authoring a chapter means choosing, in order: add a lesson, or add a
   mini-activity — as peers, not activity-inside-lesson.
2. Students must finish each item (lesson complete, or activity answered correctly) before the next
   item in the chapter unlocks. This chains across the whole topic, same as today's chapter →
   assessment → next chapter flow.
3. Code-type activities are graded by actually executing the student's code against test cases
   (stdin → expected stdout), not by string-matching a canned "answer".

## Data model changes (`apps/api/prisma/schema.prisma`)

- `MiniActivity.lessonId` → `MiniActivity.chapterId`, relation moves from `Lesson` to `Chapter`.
  `Chapter` gains `activities MiniActivity[]` alongside its existing `lessons Lesson[]`.
- New model:
  ```prisma
  model ActivityTestCase {
    id             String @id @default(cuid())
    activityId     String
    stdin          String @default("")
    expectedOutput String @default("")
    order          Int    @default(0)

    activity MiniActivity @relation(fields: [activityId], references: [id], onDelete: Cascade)
  }
  ```
  Only populated for `CODE_CHALLENGE`/`DEBUG` activities; empty for `QUIZ`/`FILL_BLANK`.
- `Lesson.order` and `MiniActivity.order` share one ordering space per chapter: a chapter's
  sequence is `[...lessons, ...activities].sort((a, b) => a.order - b.order)`. New items get
  `order = max(existing lesson/activity order in this chapter) + 1` (append to end). Admin can
  reorder via up/down controls, which just swap `order` values with the neighboring item.
- `ActivitySubmission` is unchanged in shape; for code activities its `answer` field stores the
  submitted code (rename usage, not the column).

No data migration — this is dev-only seed data, wiped and re-seeded (`npm run db:push
--accept-data-loss` then `npm run db:seed`) after the schema change, per earlier discussion this
session.

## Grading (`apps/api/src/routes/learning.ts`, `apps/api/src/routes/execute.ts`)

- Factor the Wandbox call in `execute.ts` into an exported helper `runCode(language, code, stdin):
  Promise<ExecuteCodeResponse>` so it can be called server-side (not just via the public `/execute`
  route) from the activity-submit handler.
- `POST /learning/activities/:activityId/submit`:
  - `QUIZ`/`FILL_BLANK`: unchanged — case-insensitive compare against `activity.answer`.
  - `CODE_CHALLENGE`/`DEBUG`: body carries `{ classId, code }` instead of `answer`. Server loads the
    activity's `ActivityTestCase[]`, runs `runCode` once per case, `correct = res.exitCode === 0 &&
    res.stdout.trim() === testCase.expectedOutput.trim()` for every case. Response includes
    per-case pass/fail so the UI can show which cases failed (never the expected output for a
    failed hidden case beyond what was already visible while authoring — test cases aren't secret
    from students in this app, matching the existing "no anti-cheat auto-fail" transparency stance).
- Badge evaluation (`evaluateAndAwardBadges`) call site is unchanged (still fires on `correct`).

## Sequencing & unlock (`apps/web/src/app/student/lesson/lesson.page.ts`)

- `Step` gains a third `kind: 'activity'` alongside `'lesson' | 'assessment'`, with an `activity?:
  MiniActivity` field.
- `steps` computed: per chapter, interleave `lessons` and `activities` by `order`, then append the
  chapter's assessment step (unchanged logic) before moving to the next chapter.
- New `isStepDone(step)`:
  - `lesson` → `completedLessonIds().has(step.routeId)`
  - `activity` → a correct `ActivitySubmission` exists for `(activityId, studentId, classId)`
  - `assessment` → latest submission status is `PASSED`
- New `isLocked(step)`: `false` for the first step in the whole flow; otherwise `true` unless
  `isStepDone(previousStep)`.
- Sidebar outline (`lesson.page.html`) shows a lock icon on locked steps and disables their click
  handler/routerLink. Prev/Next: `nextStep` navigation is disabled (not hidden) while the current
  step isn't done.

## Admin UI (`apps/web/src/app/admin/topic-editor/`)

- Chapter view becomes one ordered list mixing lesson cards and activity cards, with two buttons at
  chapter level: "+ Add lesson" and "+ Add mini-activity" (siblings, matching the student-facing
  sequence). Each card gets up/down reorder arrows that swap `order` with the adjacent item via a
  new `PATCH /topics/chapters/:chapterId/reorder` batch endpoint (or two `PATCH
  .../lessons|activities/:id` calls with swapped `order` — implementation detail, batch preferred
  to avoid a flash of wrong order between the two requests).
- Lesson editor: unchanged except the "Mini-activities" section is removed (activities are no
  longer nested under a lesson).
- New activity editor panel (opened by clicking an activity card): question, type, options
  (QUIZ), answer (QUIZ/FILL_BLANK), difficulty — plus, when type is `CODE_CHALLENGE`/`DEBUG`:
  starter code (Monaco, language picker) and a test-case list editor. Each test case has a stdin
  input and a "Run" button that executes the starter/current code with that stdin and captures the
  actual stdout as `expectedOutput` — same auto-capture pattern just built for code examples, applied
  per test case instead of once.

## Explicitly out of scope

- `ChapterAssessment` internals (JSON question blob, passing score, retry cooldown) — untouched,
  stays the last step of each chapter.
- Guided Challenges (`apps/api/src/routes/challenges.ts`, practice sandbox) — a separate system,
  untouched.
- Teacher grading queue — activities remain auto-graded and never enter the manual queue; no
  changes expected in `teacher/grading`.
