# Newsletter, system pages, and env-controlled landing availability

## Goals

1. Landing page's "Sign in" opens `/signin` in a new tab.
2. Visitors can subscribe to a newsletter from the landing page (and from the
   Maintenance/Coming-Soon pages below); admins can view subscribers and send them a real
   email announcement from the Admin Panel.
3. Add three system pages: 404 Not Found, Maintenance, Coming Soon.
4. An env var controls whether `/` shows the normal landing page or one of the two
   unavailability pages (`maintenance` / `coming_soon`).
5. Maintenance and Coming Soon both embed the newsletter subscribe form.
6. Subscriptions persist server-side and are manageable/sendable from the Admin Panel.

## Data model (`apps/api/prisma/schema.prisma`)

```prisma
model NewsletterSubscriber {
  id             String    @id @default(cuid())
  email          String    @unique
  subscribedAt   DateTime  @default(now())
  unsubscribedAt DateTime?
}

model NewsletterAnnouncement {
  id             String   @id @default(cuid())
  subject        String
  body           String
  sentAt         DateTime @default(now())
  recipientCount Int      @default(0)
}
```

Re-subscribing an existing (previously unsubscribed) email clears `unsubscribedAt` rather than
erroring — subscribe is idempotent.

## Email delivery (`apps/api/src/mailer.ts`)

- `nodemailer` transport built from `env.smtp` (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`,
  `SMTP_PASS`, `SMTP_FROM`), added to `apps/api/src/env.ts` following the existing
  dev-safe-default pattern (`DEV_LOGIN`, SQLite fallback documented in `.env.example`).
- If `SMTP_HOST` is unset (the local-dev default), `sendMail()` logs the message to the console
  instead of throwing — local dev never needs real SMTP creds, matching how `DEV_LOGIN` avoids
  needing real OAuth apps.
- `POST /newsletter/send` emails every subscriber with `unsubscribedAt: null` individually (not
  BCC — keeps the unsubscribe link's `:id` scoped to one recipient), appends a plain-text
  unsubscribe link (`{webOrigin}/api/newsletter/unsubscribe/:subscriberId` — no token; a cuid is
  unguessable enough for a low-stakes newsletter unsubscribe, matching this app's existing
  certificate-code un-tokenized-lookup precedent), then records one `NewsletterAnnouncement` row
  with the resulting `recipientCount`.

## API (`apps/api/src/routes/newsletter.ts`, mounted at `/api/newsletter`)

- `POST /subscribe` — public. `{ email }` → upsert by email, clearing `unsubscribedAt`.
- `GET /unsubscribe/:id` — public, plain link (not JSON) users click from an email; sets
  `unsubscribedAt = now()`, renders a minimal "You're unsubscribed" HTML response.
- `GET /subscribers` — admin. Returns `{ total, active, subscribers: [...] }`.
- `POST /send` — admin. `{ subject, body }` → sends via mailer to all active subscribers,
  returns `{ recipientCount }`.
- `GET /announcements` — admin. Past `NewsletterAnnouncement` rows, newest first.

## Landing-mode config (`apps/api/src/env.ts`, new `GET /api/config`)

- `env.landingMode: 'enabled' | 'maintenance' | 'coming_soon'` from `LANDING_MODE` (default
  `'enabled'`).
- `GET /api/config` — public, no auth (the browser bundle needs a runtime way to read a
  server-side env value; same reasoning as `/auth/me` already exposing `providers`). Returns
  `{ landingMode }`.
- Explicitly **not** related to `PlatformSettings.maintenanceMode` (the existing DB-driven,
  admin-toggled flag in `server.ts` that blocks all non-admin API traffic). That stays untouched
  and does its own unrelated job.

## Frontend routing (`apps/web/src/app/app.routes.ts`)

- New `landingGuard` (`CanActivateFn`, alongside the existing `authGuard`/`roleGuard` in
  `core/auth.guard.ts` — same file, same pattern): fetches `/config`; if `landingMode !==
  'enabled'`, returns a `UrlTree` redirect to `/maintenance` or `/coming-soon`; on fetch failure,
  fails open (`return true`) so a backend hiccup never hard-locks the marketing site.
- `''` route keeps rendering `LandingPage`, gated by `landingGuard`.
- New standalone routes: `maintenance`, `coming-soon` (directly reachable, not just via
  redirect), and a `**` wildcard → `NotFoundPage`, which **must stay the last entry** in the
  routes array (Angular matches top-down).

## New pages/components

- `apps/web/src/app/shared/newsletter-form.component.ts/html` — email input + subscribe button,
  posts to `/newsletter/subscribe`, inline success/error state. No inputs — fully self-contained.
  Added into `site-footer.component` (covers landing + About/Docs/Support/Terms/Privacy) and
  embedded directly in Maintenance/Coming-Soon (which don't use the full site chrome).
- `apps/web/src/app/not-found/not-found.page.ts/html` — dark hero, matching `PublicPageComponent`
  styling, "Page not found" + link home.
- `apps/web/src/app/maintenance/maintenance.page.ts/html` — "Down for maintenance" messaging +
  `<app-newsletter-form>`.
- `apps/web/src/app/coming-soon/coming-soon.page.ts/html` — "Coming soon" messaging +
  `<app-newsletter-form>`.
- `apps/web/src/app/admin/newsletter/newsletter.page.ts/html` — subscriber total/active counts,
  compose form (subject + body), "Send to N subscribers" button, send history list. New sidebar
  nav entry in `admin-shell.page.html`.

## Explicitly out of scope

- No unsubscribe *token* (bare id link) — acceptable for a newsletter, not a security boundary.
- No subscriber CSV export, segmentation, or scheduled sends — just list + compose + send now.
- No change to `PlatformSettings.maintenanceMode` or its existing API-blocking behavior.
