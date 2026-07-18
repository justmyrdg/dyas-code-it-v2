# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

DyasCodeIT — a classroom coding platform (per `docs/specs/2026-07-18-dyascodeit-design.md`, the
source of truth for scope and architecture decisions). Students join classes, work through
topic → chapter → lesson curriculum with Monaco-editor code examples and auto-graded
mini-activities, take chapter assessments, and earn certificates. Teachers manage classes,
grade submissions, and can upgrade to a paid tier via Stripe. Admins author curriculum. A
built-in AI tutor ("Dyas", via Claude) gives Socratic hints rather than direct answers.

This is an early-stage build: the API has real route handlers; the Angular frontend currently
only has `landing`, `core` (auth guard/service, API service), and `shared` (icons) — most routes
declared in `app.routes.ts` (student/teacher/admin shells and pages) don't have source files yet.
Expect to be creating those pages from scratch against the design doc.

## Monorepo layout

npm workspaces, three packages:

- `packages/shared` — pure TypeScript: enums, model interfaces (mirroring Prisma models), and
  request/response DTOs, shared by both apps as `@dyascodeit/shared`. Built with `tsc`; **must be
  built before `apps/api` or `apps/web` will see type changes** (they import compiled `dist/`, not
  source).
- `apps/api` — Express 5 + TypeScript + Prisma/PostgreSQL. Layered `routes/ → prisma` (no service
  layer yet). JWT session cookie auth via middleware; role guards (`STUDENT`/`TEACHER`/`ADMIN`)
  per route group.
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

## Architecture notes

- **Env config**: `apps/api/src/env.ts` centralizes all env vars with dev-safe defaults (see
  `apps/api/.env.example` for the full list and setup notes, e.g. the SQLite fallback for local
  dev without Postgres). `DEV_LOGIN=true` (default outside production) enables a passwordless
  dev-login endpoint — use this instead of setting up real OAuth apps during local development.
- **Auth**: `apps/api/src/auth/jwt.ts`. `attachUser` middleware runs on every request and silently
  attaches `req.user` from the `dyas_session` httpOnly cookie if valid — it never rejects.
  `requireAuth`/`requireRole(...)` are applied per-route to actually enforce access.
- **Stripe webhook ordering matters**: in `apps/api/src/server.ts`, the `/api/billing/webhook`
  route is mounted with `express.raw()` *before* the global `express.json()` middleware, because
  Stripe signature verification needs the raw body. Keep any new raw-body routes above the json
  parser too.
- **Dyas AI tutor**: `apps/api/src/dyas/prompt.ts` holds the system prompt enforcing Socratic,
  hint-only behavior (never give direct answers to activities/assessments). Preserve this
  constraint if you touch tutor-related routes or prompts.
- **Code execution**: student code runs via the external Wandbox API (`apps/api/src/routes/execute.ts`),
  proxied through the API rather than executed in-process. (We used the public Piston API until it
  went whitelist-only on 2/15/2026 — `PISTON_URL`/`pistonUrl` no longer exist; don't reintroduce
  them without checking Piston access has actually been restored.) Java submissions get one
  narrow server-side rewrite (`public class Main` → `class Main`) because Wandbox always compiles
  the file as `prog.java`, which conflicts with Java's public-class-must-match-filename rule.
- **Frontend API access**: all HTTP calls go through `apps/web/src/app/core/api.service.ts`, a
  thin `HttpClient` wrapper that hardcodes `withCredentials: true` and the `:3000/api` base — use
  it rather than injecting `HttpClient` directly in new components.
- **Design tokens**: brand colors (red `#E4000F`, blue `#1B47E0`, ink `#0A0E18`, yellow `#FFD400`,
  green `#00A651`) and fonts (Poppins + Rubik) live in the Tailwind theme per the design doc —
  match these when building new UI rather than introducing new colors/fonts.
- **Prisma schema** (`apps/api/prisma/schema.prisma`) is the canonical data model — check it
  before adding fields elsewhere (e.g. shared DTOs) to keep them in sync.
