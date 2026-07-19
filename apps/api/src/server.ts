import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './env.js';
import { attachUser } from './auth/jwt.js';
import { authRouter } from './routes/auth.js';
import { topicsRouter } from './routes/topics.js';
import { classesRouter, enrollmentsRouter } from './routes/classes.js';
import { learningRouter, certVerifyRouter } from './routes/learning.js';
import { sandboxRouter } from './routes/sandbox.js';
import { challengesRouter } from './routes/challenges.js';
import { executeRouter } from './routes/execute.js';
import { dyasRouter } from './routes/dyas.js';
import { billingRouter, stripeWebhookHandler } from './routes/billing.js';
import { adminRouter } from './routes/admin.js';
import { newsletterRouter } from './routes/newsletter.js';
import { getPlatformSettings } from './settings.js';

const app = express();

// Two separate frontends call this API: the signed-in app (env.webOrigin) and the marketing
// site (env.marketingOrigin) — both need to be allowed, unlike the single-origin setup before
// the marketing frontend was split out.
app.use(cors({ origin: [env.webOrigin, env.marketingOrigin], credentials: true }));

// Stripe webhook needs the raw body — must be registered before express.json()
app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), stripeWebhookHandler);

app.use(express.json());
app.use(cookieParser());
app.use(attachUser);

app.get('/api/health', (_req, res) => res.json({ ok: true }));

// Public, unauthenticated — the browser bundle's only runtime way to read a server-side env var.
// Unrelated to PlatformSettings.maintenanceMode below; purely controls what renders at "/".
app.get('/api/config', (_req, res) => res.json({ landingMode: env.landingMode, appOrigin: env.webOrigin }));

// Blocks non-admin traffic while the admin-toggled maintenance flag is on. Auth and the
// newsletter subscribe/unsubscribe links stay open so admins can still sign in to flip it back
// off, and visitors can still subscribe from the Maintenance/Coming-Soon pages.
app.use(async (req, res, next) => {
  if (
    req.path.startsWith('/api/auth') ||
    req.path.startsWith('/api/admin') ||
    req.path.startsWith('/api/newsletter')
  ) {
    return next();
  }
  if (req.user?.role === 'ADMIN') return next();
  const settings = await getPlatformSettings();
  if (settings.maintenanceMode) {
    return res.status(503).json({ error: 'DyasCodeIT is temporarily down for maintenance. Please check back soon.' });
  }
  next();
});

app.use('/api/auth', authRouter);
app.use('/api/topics', topicsRouter);
app.use('/api/classes', classesRouter);
app.use('/api/enrollments', enrollmentsRouter);
app.use('/api/learning', learningRouter);
app.use('/api/certificates/verify', certVerifyRouter);
app.use('/api/sandbox', sandboxRouter);
app.use('/api/challenges', challengesRouter);
app.use('/api/execute', executeRouter);
app.use('/api/dyas', dyasRouter);
app.use('/api/billing', billingRouter);
app.use('/api/admin', adminRouter);
app.use('/api/newsletter', newsletterRouter);

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(env.port, () => {
  console.log(`DyasCodeIT API listening on http://localhost:${env.port}`);
});
