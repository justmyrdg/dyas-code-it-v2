# DyasCodeIT — Foundation Build Design

**Date:** 2026-07-18 · **Status:** Approved (scope/DB/exec/monorepo chosen by owner)

## What we're building

A classroom coding platform per `uploads/DyasCodeIT_PLAN.md` (claude.ai/design project
"Dyas Code IT plan") and its screen designs (`DyasCodeIT Screens.dc.html`, `Landing Page.dc.html`).

**This milestone — Foundation + core flows:**
- Monorepo (npm workspaces): `apps/web` (Angular + Tailwind), `apps/api` (Express + TypeScript),
  `packages/shared` (interfaces/enums/DTOs shared by both).
- All designed screens implemented as working Angular pages (desktop/tablet/mobile responsive).
- Auth: GitHub + Google OAuth2 → JWT cookie session. Dev-login fallback when OAuth keys absent.
- Admin curriculum CRUD (topics → chapters → lessons → code examples → mini-activities → assessments).
- Teacher: create classes (free tier limit 2), class codes, roster, grading queue, announcements,
  Stripe Checkout upgrade to Premium + webhook handling.
- Student: join class by code, dashboard, lesson viewer with Monaco editor, run code via Piston API,
  mini-activities with auto-grading, chapter assessments, progress, certificates (record + verify
  endpoint; PDF/QR simplified), practice sandbox with versions, Dyas AI chat (Claude API, Socratic
  guardrails).
- Deferred: voice I/O, plagiarism detection, PDF certificate rendering, diff viewer polish,
  email notifications, analytics depth.

## Decisions

| Area | Choice |
|---|---|
| Monorepo | npm workspaces, root scripts via npm-run-all |
| Frontend | Angular (latest CLI, standalone, zoneless-ready), Tailwind v4, no UI component libraries, SVG icons only (no emoji) |
| Editor / exec | Monaco editor; execution proxied by API to Piston (emkc.org) |
| Backend | Express 5 + TypeScript, Prisma + PostgreSQL |
| Auth | Manual OAuth2 (GitHub, Google) → signed JWT in httpOnly cookie; roles: STUDENT / TEACHER / ADMIN |
| Payments | Stripe Checkout + Billing webhook (premium teacher tier) |
| AI | Anthropic Claude API — Dyas tutor with system prompt enforcing hint-only Socratic behavior |

## Architecture

- `packages/shared` — pure TS types: entities mirroring Prisma models + request/response DTOs +
  enums. Built with `tsc`, consumed as workspace dep `@dyascodeit/shared`.
- `apps/api` — layered: `routes/ → services/ → prisma`. JWT middleware attaches `req.user`.
  Role guards per route group. Stripe webhook raw-body route mounted before json parser.
- `apps/web` — standalone components, route groups `/ (landing)`, `/signin`, `/student/**`,
  `/teacher/**`, `/admin/**` with role guards; `ApiService` (fetch, credentials include);
  design tokens (colors: red #E4000F, blue #1B47E0, ink #0A0E18, yellow #FFD400, green #00A651;
  fonts Poppins + Rubik) in Tailwind theme.

## Verification

`npm run build` (all three), `npm run dev` — API on :3000, web on :4200; seed script creates
admin/teacher/student + "Python Basics" topic; manual pass through core flows.
