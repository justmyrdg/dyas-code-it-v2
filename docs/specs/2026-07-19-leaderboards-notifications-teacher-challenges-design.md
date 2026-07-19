# Leaderboards/Streaks, Notifications, Teacher-Authored Challenges — Design

## Context

Three independent feature additions, approved together for sequential implementation.
A fourth candidate (class discussion/Q&A) was explicitly deferred — open student-to-student
text threads create an academic-integrity surface (answer sharing) the platform's existing
integrity system (`apps/api/src/integrity.ts`) isn't designed to police, so it's out of scope
here.

Build order: leaderboards → notifications → teacher-authored challenges. Each is additive
(new tables / nullable columns), no destructive migrations.

---

## 1. Leaderboards & streaks

**Data model** — new `PointsEvent`:

```prisma
enum PointsSource {
  LESSON
  ACTIVITY
  ASSESSMENT
  CHALLENGE
}

model PointsEvent {
  id        String       @id @default(cuid())
  studentId String
  classId   String
  source    PointsSource
  points    Int
  createdAt DateTime     @default(now())

  student   User      @relation(fields: [studentId], references: [id], onDelete: Cascade)
  classRoom ClassRoom @relation(fields: [classId], references: [id], onDelete: Cascade)

  @@index([classId, studentId])
}
```

Points awarded: lesson complete = 5, activity correct = 10, assessment passed = 25, challenge
completed = 15 (flat constants, not configurable via `PlatformSettings` — YAGNI until a teacher
asks for tuning).

**Write sites** (mirrors existing `evaluateAndAwardBadges` call sites, one `prisma.pointsEvent.create`
alongside each):
- `apps/api/src/routes/learning.ts` — lesson-complete, activity-correct, assessment-passed handlers.
- `apps/api/src/routes/challenges.ts` — challenge-completed handler.

Idempotency: these handlers already guard against duplicate awards for badges (e.g. only fire on
the transition into `completed`/`PASSED`/`correct`); reuse the same guard so `PointsEvent` isn't
double-written on resubmission.

**Streak**: not a stored column. Computed on read as the count of consecutive calendar days
(ending today or yesterday) with ≥1 `PointsEvent` for that student, across all their classes.
Query: distinct `DATE(createdAt)` for the student, walked backward in application code (small
row count per student, no need for a SQL window function).

**API**:
- `GET /learning/classes/:id/leaderboard` — returns `[{ studentId, name, avatarUrl, points, rank }]`
  for that class, `?range=week|all` (default `all`; `week` sums only the last 7 days). Enrolled
  students and the class's teacher can call it.
- `GET /learning/streak` — `{ currentStreak, longestStreak }` for the logged-in student, own data only.

**UI**:
- Student: new "Leaderboard" tab on the class detail page (`student/class-detail/`), simple
  ranked table with avatar/name/points, current student's row highlighted.
- Student dashboard (`student/dashboard/`): a streak counter card ("🔥 N day streak" — actually
  use the existing `app-icon` set, not an emoji, per the no-emoji UI convention) alongside
  existing stats.
- Teacher: same leaderboard table surfaced read-only on `teacher/class-detail/`.

---

## 2. Notifications

**Data model** — new `Notification`:

```prisma
enum NotificationType {
  GRADE
  ASSESSMENT_AVAILABLE
  ANNOUNCEMENT
}

model Notification {
  id        String           @id @default(cuid())
  userId    String
  type      NotificationType
  title     String
  body      String           @default("")
  link      String?
  read      Boolean          @default(false)
  createdAt DateTime         @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, read])
}
```

No due-date notion exists on `ChapterAssessment` (only a retry cooldown), so `ASSESSMENT_AVAILABLE`
fires once when a new assessment becomes reachable for a student (i.e. they complete the last
lesson gating it), not a deadline reminder. Adding a real `dueAt` field is out of scope — flagged
as a future follow-up if teachers want deadline reminders.

**Write sites**:
- `AssessmentSubmission` graded (`GRADE`) — `learning.ts` grading handler.
- New assessment reachable (`ASSESSMENT_AVAILABLE`) — same lesson-complete handler in `learning.ts`
  that currently advances the student to the next step.
- `Announcement` created (`ANNOUNCEMENT`) — `classes.ts` announcement-create handler, fanned out
  to every active enrollment in that class.

**API**:
- `GET /notifications?unreadOnly=true` — list for the logged-in user, newest first, capped (e.g. 50).
- `POST /notifications/:id/read`, `POST /notifications/read-all`.

**Email digest**: opt-in only (default off), one new `User.notifyByEmail Boolean @default(false)`
column. A daily cron-less approach — reuse `apps/api/src/mailer.ts`'s `sendMail` triggered by a
simple `POST /notifications/digest/run` endpoint guarded by a shared-secret header, invoked by an
OS-level scheduled task in production (matches this project's "no in-process job queue" posture —
nothing else in the codebase runs background jobs). Documented in `.env.example` as optional.

**UI**:
- Bell icon in each shell's top bar (admin/teacher/student), badge count = unread, dropdown list
  of recent notifications, click marks read and navigates to `link`.
- Notification preferences (email digest toggle) added to the student's existing settings/profile
  area if one exists, else a small section on the dashboard.

---

## 3. Teacher-authored custom challenges

**Data model** — extend `Challenge`:

```prisma
model Challenge {
  ...
  classId String?
  class   ClassRoom? @relation(fields: [classId], references: [id], onDelete: Cascade)
}
```

`classId = null` → global catalog (current admin-authored challenges, unchanged behavior).
`classId` set → owned by that class's teacher, visible only to students enrolled in that class.

**API** (`apps/api/src/routes/challenges.ts`):
- New teacher-scoped routes, `requireRole('TEACHER')` + an ownership check (`challenge.class.teacherId === req.user.id`)
  on every mutating route:
  - `POST /teacher/classes/:classId/challenges`
  - `PATCH /teacher/challenges/:id`, `DELETE /teacher/challenges/:id`
  - `POST /teacher/challenges/:id/test-cases`, `PATCH /teacher/test-cases/:id`, `DELETE /teacher/test-cases/:id`
  - `POST /teacher/challenges/:id/hints` (append/edit hint list)
- These mirror the existing admin handlers almost exactly — factor the shared create/update/test-case
  logic into plain functions the admin and teacher route handlers both call, rather than duplicating
  the Prisma calls.
- Student-facing `GET /challenges` (list) and `GET /challenges/:id` (detail) extended: a student sees
  global challenges (`classId: null`) plus challenges whose `classId` is one of their active
  enrollments. Existing hint-reveal / solution-gating rules (`hintsAvailable`, 403 until
  `ChallengeAttempt.completed`) are unchanged and apply the same way to class-scoped challenges.

**UI**:
- New `teacher/challenges/` page (reuses the admin challenges page's Monaco + test-case editor
  components, scoped to `POST /teacher/classes/:classId/challenges` instead of the admin endpoint),
  linked from `teacher/class-detail/`.
- Student practice-editor/challenge list: no structural change, just a richer result set from the
  existing endpoints — class-scoped challenges appear alongside global ones, no visual distinction
  required beyond what's already there (title/difficulty/language).

---

## Out of scope (explicitly deferred)

- Class discussion/Q&A (cheating surface, deferred by user).
- Configurable point values per `PlatformSettings`.
- True assessment due dates / deadline reminders (no `dueAt` field exists yet).
- In-process background job scheduler for the notification digest — relies on an external
  scheduled trigger, consistent with this codebase having no existing job runner.
