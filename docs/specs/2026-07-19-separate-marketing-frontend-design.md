# Separate marketing frontend

## Goal

Split the public marketing/info site (landing, About, Docs, Support, Terms, Privacy,
Maintenance, Coming Soon, 404) into its own Angular app, separate from the authenticated
product app (sign-in, certificate verification, student/teacher/admin). Same monorepo, same
API, two independently-servable/deployable Angular frontends.

## Scope split

**New `apps/marketing`** (dev port `4300`): `''` (landing, gated by `landingGuard`), `about`,
`docs`, `support`, `terms`, `privacy`, `maintenance`, `coming-soon`, `**` → its own 404.

**`apps/web`** (unchanged dev port `4200`), trimmed to: `signin`, `auth/complete`,
`verify/:code`, `student/**`, `teacher/**`, `admin/**`, `**` → its own 404. Chosen per your
answer: sign-in stays here so post-login navigation to `/student`/`/teacher`/`/admin` is a normal
same-app SPA route, not a cross-app redirect.

## No shared Angular library needed

Checked actual usage before assuming a `packages/ui` split was necessary: every consumer of
`SiteHeaderComponent`, `SiteFooterComponent`, `PublicPageComponent`, and
`NewsletterFormComponent` is a page moving to `marketing` — none of them are used by
signin/verify/student/teacher/admin. So those four components move wholesale into
`apps/marketing/src/app/shared/`, deleted from `apps/web`.

`IconComponent` + `icons.ts` **is** used by both (34 usages in `apps/web`, mostly
student/teacher/admin; 5 in the pages moving out) and by `ApiService` (both apps call the same
API). Both are tiny, dependency-free files — cheaper to duplicate one copy into
`apps/marketing/src/app/shared/` and `apps/marketing/src/app/core/` than to stand up a shared
Angular library (`ng-packagr` build, peer deps, etc.) for two small files. `packages/shared`
(pure-TS DTOs/enums, already built and consumed by both `apps/api` and `apps/web`) stays as-is
and `apps/marketing` depends on it too, the same way `apps/web` does.

## Cross-app links (no more `routerLink` between them)

- `apps/marketing`'s site-header/footer "Sign in"/"Get started" currently `routerLink="/signin"`.
  Since `/signin` now lives on a different origin, these become plain `<a [href]>` built from a
  new `appOrigin` field returned by `GET /api/config` (reusing `env.webOrigin`, which already
  exists for OAuth callback URLs — no new env var needed for this direction).
- `apps/web`'s admin/student/teacher shell logos, the sign-in page's logo/"Back home" link, and
  the certificate-verify page's "Back to DyasCodeIT" link currently `routerLink="/"`. These
  become plain `<a href>` to a new hardcoded `MARKETING_ORIGIN` constant
  (`apps/web/src/app/core/marketing-origin.ts`), matching this codebase's existing convention of
  hardcoding the API base URL in `ApiService` rather than using Angular environment files.

## API changes (`apps/api`)

- `server.ts`: CORS currently allows only `env.webOrigin`. Add `env.marketingOrigin` (new
  `MARKETING_ORIGIN` env var, default `http://localhost:4300`) and allow both origins.
- `GET /api/config` response gains `appOrigin: env.webOrigin` alongside the existing
  `landingMode`.

## New app scaffold

`apps/marketing` scaffolded as a standard standalone Angular CLI project (mirroring
`apps/web`'s `angular.json`/`tsconfig*.json`/`postcss` setup, same Angular/Tailwind versions),
added to the npm workspace. Root `package.json` gets a `dev:marketing` script folded into the
parallel `dev` script, and the `build` script order becomes
`shared → api → web → marketing` (order between `web`/`marketing` doesn't matter, both only
depend on `shared`).

## Explicitly out of scope

- No change to `apps/api` route structure or business logic beyond the CORS/`config` additions
  above.
- No production deployment config (reverse proxy, subdomain routing) — dev-server origins only,
  matching this app's existing all-hardcoded-localhost convention.
