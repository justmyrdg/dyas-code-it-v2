# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

DyasCodeIT — a classroom coding platform (per `docs/specs/2026-07-18-dyascodeit-design.md`, the
source of truth for scope and architecture decisions). Students join classes, work through
topic → chapter → lesson curriculum with Monaco-editor code examples and auto-graded
mini-activities, take chapter assessments, and earn certificates and badges. Teachers manage
classes, grade submissions, and can upgrade to a paid tier via Stripe. Admins author curriculum
and guided coding challenges. A built-in AI tutor ("Dyas", via Claude) gives Socratic hints
rather than direct answers, with optional voice input/output.

The Angular frontend is fully built out (admin/teacher/student shells and all their pages have
source files) — this is no longer an early scaffold. When extending a feature, check the
existing page/route for the pattern in use (e.g. `resource()` for data loading, admin CRUD
pages under `apps/web/src/app/admin/*`) rather than introducing a new one.

## Monorepo layout

npm workspaces, three packages:

- `packages/shared` — pure TypeScript: enums, model interfaces (mirroring Prisma models), and
  request/response DTOs, shared by both apps as `@dyascodeit/shared`. Built with `tsc`; **must be
  built before `apps/api` or `apps/web` will see type changes** (they import compiled `dist/`, not
  source).
- `apps/api` — Express 5 + TypeScript + Prisma/PostgreSQL. Layered `routes/ → prisma` plus a few
  top-level helper modules (`badges.ts`, `certificates.ts`, `integrity.ts`, `settings.ts`) that
  routes call into — no formal service layer. JWT session cookie auth via middleware; role guards
  (`STUDENT`/`TEACHER`/`ADMIN`) per route group.
- `apps/web` — Angular (standalone components, latest CLI), Tailwind v4, Monaco editor. Route
  groups: `/` (landing), `/signin`, `/student/**`, `/teacher/**`, `/admin/**`, each behind a role
  guard. SVG icons only, no emoji, no third-party UI component libraries.

## Commands

Run from the repo root unless noted.

```bash
npm run dev              # both api (:3000) and web (:4200) concurrently
npm run dev:api          # api only
npm run dev:web          # web only
npm run build            # shared -> api -> web, in that order (order matters)

npm run db:migrate       # prisma migrate dev (apps/api)
npm run db:seed          # seeds admin/teacher/student + a "Python Basics" topic
```

Inside `apps/api`:
```bash
npm run db:push          # push schema without a migration (quick local iteration)
npm run db:generate      # regenerate Prisma client after schema.prisma changes
npx tsc --noEmit         # typecheck only
```

Inside `apps/web`:
```bash
ng test                  # Vitest unit tests
ng build                 # production build to dist/
```

Inside `packages/shared`:
```bash
npm run dev              # tsc --watch, needed when actively changing shared types
                          #  alongside api/web dev servers
```

There is no root-level lint/test aggregation script — run each workspace's own commands.

### Windows: Prisma client generation `EPERM`

`prisma generate`/`db push` can fail with `EPERM` renaming `query_engine-windows.dll.node` if a
dev API server is still holding the file. Kill whatever's listening on :3000 first:
```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }
```

## Architecture notes

- **Env config**: `apps/api/src/env.ts` centralizes all env vars with dev-safe defaults (see
  `apps/api/.env.example` for the full list and setup notes, e.g. the SQLite fallback for local
  dev without Postgres). `DEV_LOGIN=true` (default outside production) enables a passwordless
  dev-login endpoint (`POST /api/auth/dev-login`) — use this instead of setting up real OAuth apps
  during local development.
- **Auth**: `apps/api/src/auth/jwt.ts`. `attachUser` middleware runs on every request and silently
  attaches `req.user` from the `dyas_session` httpOnly cookie if valid — it never rejects.
  `requireAuth`/`requireRole(...)` are applied per-route to actually enforce access.
- **Stripe webhook ordering matters**: in `apps/api/src/server.ts`, the `/api/billing/webhook`
  route is mounted with `express.raw()` *before* the global `express.json()` middleware, because
  Stripe signature verification needs the raw body. Keep any new raw-body routes above the json
  parser too. The same file also gates all non-admin/non-auth traffic behind
  `PlatformSettings.maintenanceMode` (`apps/api/src/settings.ts`).
- **Dyas AI tutor**: `apps/api/src/dyas/prompt.ts` holds the system prompt enforcing Socratic,
  hint-only behavior (never give direct answers to activities/assessments). Preserve this
  constraint if you touch tutor-related routes or prompts. Voice is browser-side only (Web Speech
  API in `apps/web/src/app/student/dyas/dyas-panel.component.ts`) — no server-side STT/TTS.
- **Code execution**: student code runs via the external Wandbox API (`apps/api/src/routes/execute.ts`),
  proxied through the API rather than executed in-process. (We used the public Piston API until it
  went whitelist-only on 2/15/2026 — `PISTON_URL`/`pistonUrl` no longer exist; don't reintroduce
  them without checking Piston access has actually been restored.) Java submissions get one
  narrow server-side rewrite (`public class Main` → `class Main`) because Wandbox always compiles
  the file as `prog.java`, which conflicts with Java's public-class-must-match-filename rule.
- **Lesson player is a unified sequential flow**: `apps/web/src/app/student/lesson/lesson.page.ts`
  builds one ordered `Step[]` per class — every lesson in chapter order, with each chapter's
  assessment inserted as a pseudo-step right after that chapter's last lesson (route id
  `assessment-<assessmentId>`). The assessment component (`student/assessment/assessment.page.ts`)
  is reused as a plain child component here, not just at its own standalone route. Prev/Next walk
  this combined list. Opening a class from a class card calls
  `GET /learning/classes/:id/resume` (first incomplete lesson) rather than landing on a class
  detail page.
- **Certificates**: `apps/api/src/certificates.ts` — `verificationHash` is a real HMAC-SHA256
  signature over `studentId:classId:code:issuedAt` (keyed with `env.jwtSecret`), verified on every
  public lookup (`GET /api/certificates/verify/:code`), not just a base64 encode. QR codes are
  generated server-side (`qrcode` package) as data URLs and attached to certificate responses
  (`qrDataUrl`), never persisted. The student certificate view
  (`student/certificates/certificate-view.page.ts`) renders a literal A4-landscape (297mm×210mm)
  printable document with `print-color-adjust: exact` so the dark themed background survives
  printing/PDF export.
- **Badges**: `apps/api/src/badges.ts` — a static catalog (`BADGE_CATALOG`) upserted into the
  `Badge` table on first use, evaluated via `evaluateAndAwardBadges(studentId)` which must be
  called after any action that could unlock one (lesson complete, activity/assessment pass,
  project/challenge created/completed — see call sites in `learning.ts`, `sandbox.ts`,
  `challenges.ts`). Awarding is idempotent; add new badges to `BADGE_CATALOG` rather than a
  migration.
- **Guided challenges**: `apps/api/src/routes/challenges.ts`. Hints are progressive by design —
  the student-facing list/detail endpoints strip `hints`/`solutionCode` and only return
  `hintsAvailable`; hint text is handed out one at a time via `POST /:id/hint`, and
  `solutionCode` is 403-gated until `ChallengeAttempt.completed` is true (`GET /:id/solution`).
  Don't loosen this by including full `hints`/`solutionCode` in a list response.
- **Anti-cheating signals are advisory only, never auto-fail**: `apps/api/src/integrity.ts`.
  Assessment submissions get a token-overlap similarity score against classmates' CODE-kind
  answers (`checkSubmissionForSimilarity`, flagged at ≥75% Jaccard similarity) and client-reported
  `FOCUS_LOST`/`LARGE_PASTE` events (tab-switch detection + Monaco's `onDidPaste`, wired in
  `student/assessment/assessment.page.ts` and `shared/monaco-editor.component.ts`). These surface
  as a flag in the teacher grading queue — they must never change grading/pass-fail logic.
- **Frontend API access**: all HTTP calls go through `apps/web/src/app/core/api.service.ts`, a
  thin `HttpClient` wrapper that hardcodes `withCredentials: true` and the `:3000/api` base — use
  it rather than injecting `HttpClient` directly in new components.
- **Design tokens**: brand colors (red `#E4000F`, blue `#1B47E0`, ink `#0A0E18`, yellow `#FFD400`,
  green `#00A651`) and fonts (Poppins + Rubik) live in the Tailwind theme per the design doc —
  match these when building new UI rather than introducing new colors/fonts. App pages (student/
  teacher/admin) should occupy the full container width — don't add `max-w-*` constraints to their
  root wrapper (the marketing `landing` page is the one intentional exception).
- **Prisma schema** (`apps/api/prisma/schema.prisma`) is the canonical data model — check it
  before adding fields elsewhere (e.g. shared DTOs) to keep them in sync.
