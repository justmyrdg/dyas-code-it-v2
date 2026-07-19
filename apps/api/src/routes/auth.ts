import { Router } from 'express';
import type { AuthStatusResponse } from '@dyascodeit/shared';
import { env } from '../env.js';
import { prisma } from '../prisma.js';
import { COOKIE_NAME, requireAuth, sessionCookieOptions, signSession } from '../auth/jwt.js';
import { hashPassword, verifyPassword } from '../passwords.js';

export const authRouter = Router();

function webRedirect(path: string) {
  return `${env.webOrigin}${path}`;
}

async function upsertOAuthUser(input: {
  provider: 'GITHUB' | 'GOOGLE';
  providerId: string;
  name: string;
  email: string;
  avatarUrl: string | null;
  role?: 'STUDENT' | 'TEACHER';
}) {
  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { provider: input.provider, providerId: input.providerId },
        { email: input.email },
      ],
    },
  });
  if (existing) return existing;
  return prisma.user.create({
    data: {
      provider: input.provider,
      providerId: input.providerId,
      name: input.name,
      email: input.email,
      avatarUrl: input.avatarUrl,
      role: input.role ?? 'STUDENT',
    },
  });
}

// ---------- status ----------

authRouter.get('/me', async (req, res) => {
  const body: AuthStatusResponse = {
    user: req.user
      ? { ...req.user, provider: 'DEV', createdAt: '' }
      : null,
    providers: {
      github: Boolean(env.github.clientId),
      google: Boolean(env.google.clientId),
      dev: env.devLogin,
    },
  };
  res.json(body);
});

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(COOKIE_NAME, { path: '/' });
  res.json({ ok: true });
});

// ---------- email + password ----------

authRouter.post('/register', async (req, res) => {
  const { name, email, password, role } = req.body as {
    name?: string;
    email?: string;
    password?: string;
    role?: 'STUDENT' | 'TEACHER';
  };
  if (!name?.trim() || !email?.trim() || !password) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: 'Password must be at least 8 characters' });
  }
  const normalizedEmail = email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({ where: { email: normalizedEmail } });
  if (existing) return res.status(409).json({ error: 'An account with this email already exists' });

  const passwordHash = await hashPassword(password);
  const user = await prisma.user.create({
    data: {
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      provider: 'PASSWORD',
      role: role === 'TEACHER' ? 'TEACHER' : 'STUDENT',
    },
  });
  res.cookie(COOKIE_NAME, signSession(user.id), sessionCookieOptions());
  const { passwordHash: _passwordHash, ...safeUser } = user;
  res.status(201).json({ ok: true, user: safeUser });
});

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body as { email?: string; password?: string };
  if (!email?.trim() || !password) return res.status(400).json({ error: 'Email and password are required' });

  const user = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || user.provider !== 'PASSWORD' || !user.passwordHash) {
    return res.status(401).json({ error: 'Incorrect email or password' });
  }
  const valid = await verifyPassword(password, user.passwordHash);
  if (!valid) return res.status(401).json({ error: 'Incorrect email or password' });

  res.cookie(COOKIE_NAME, signSession(user.id), sessionCookieOptions());
  const { passwordHash: _passwordHash, ...safeUser } = user;
  res.json({ ok: true, user: safeUser });
});

// ---------- dev login (no OAuth keys needed) ----------

authRouter.post('/dev-login', async (req, res) => {
  if (!env.devLogin) return res.status(403).json({ error: 'Dev login disabled' });
  const role = (req.body?.role ?? 'STUDENT') as 'STUDENT' | 'TEACHER' | 'ADMIN';
  const email = `dev-${role.toLowerCase()}@dyascodeit.local`;
  const names = { STUDENT: 'Sarah Santos', TEACHER: 'Alex Reyes', ADMIN: 'Dyas Admin' };
  const user = await prisma.user.upsert({
    where: { email },
    update: {},
    create: { email, name: names[role], role, provider: 'DEV', providerId: email },
  });
  res.cookie(COOKIE_NAME, signSession(user.id), sessionCookieOptions());
  res.json({ ok: true, user });
});

// ---------- GitHub OAuth ----------

authRouter.get('/github', (req, res) => {
  const role = req.query.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
  const params = new URLSearchParams({
    client_id: env.github.clientId,
    redirect_uri: `${env.apiBaseUrl}/api/auth/github/callback`,
    scope: 'read:user user:email',
    state: role,
  });
  res.redirect(`https://github.com/login/oauth/authorize?${params}`);
});

authRouter.get('/github/callback', async (req, res) => {
  try {
    const code = String(req.query.code ?? '');
    const role = req.query.state === 'TEACHER' ? 'TEACHER' : 'STUDENT';
    const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        client_id: env.github.clientId,
        client_secret: env.github.clientSecret,
        code,
      }),
    });
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) throw new Error('No access token from GitHub');

    const ghHeaders = { Authorization: `Bearer ${access_token}`, Accept: 'application/vnd.github+json' };
    const ghUser = (await (await fetch('https://api.github.com/user', { headers: ghHeaders })).json()) as {
      id: number; login: string; name: string | null; email: string | null; avatar_url: string;
    };
    let email = ghUser.email;
    if (!email) {
      const emails = (await (await fetch('https://api.github.com/user/emails', { headers: ghHeaders })).json()) as
        { email: string; primary: boolean }[];
      email = emails.find((e) => e.primary)?.email ?? emails[0]?.email ?? `${ghUser.login}@users.noreply.github.com`;
    }
    const user = await upsertOAuthUser({
      provider: 'GITHUB',
      providerId: String(ghUser.id),
      name: ghUser.name ?? ghUser.login,
      email,
      avatarUrl: ghUser.avatar_url,
      role,
    });
    res.cookie(COOKIE_NAME, signSession(user.id), sessionCookieOptions());
    res.redirect(webRedirect('/auth/complete'));
  } catch (err) {
    console.error('GitHub OAuth failed', err);
    res.redirect(webRedirect('/signin?error=github'));
  }
});

// ---------- Google OAuth ----------

authRouter.get('/google', (req, res) => {
  const role = req.query.role === 'TEACHER' ? 'TEACHER' : 'STUDENT';
  const params = new URLSearchParams({
    client_id: env.google.clientId,
    redirect_uri: `${env.apiBaseUrl}/api/auth/google/callback`,
    response_type: 'code',
    scope: 'openid email profile',
    state: role,
  });
  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

authRouter.get('/google/callback', async (req, res) => {
  try {
    const code = String(req.query.code ?? '');
    const role = req.query.state === 'TEACHER' ? 'TEACHER' : 'STUDENT';
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: env.google.clientId,
        client_secret: env.google.clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: `${env.apiBaseUrl}/api/auth/google/callback`,
      }),
    });
    const { access_token } = (await tokenRes.json()) as { access_token?: string };
    if (!access_token) throw new Error('No access token from Google');

    const gUser = (await (
      await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${access_token}` },
      })
    ).json()) as { id: string; email: string; name: string; picture: string | null };

    const user = await upsertOAuthUser({
      provider: 'GOOGLE',
      providerId: gUser.id,
      name: gUser.name,
      email: gUser.email,
      avatarUrl: gUser.picture,
      role,
    });
    res.cookie(COOKIE_NAME, signSession(user.id), sessionCookieOptions());
    res.redirect(webRedirect('/auth/complete'));
  } catch (err) {
    console.error('Google OAuth failed', err);
    res.redirect(webRedirect('/signin?error=google'));
  }
});

// ---------- profile ----------

authRouter.patch('/profile', requireAuth, async (req, res) => {
  const { name } = req.body as { name?: string };
  if (!name?.trim()) return res.status(400).json({ error: 'Name is required' });
  const user = await prisma.user.update({ where: { id: req.user!.id }, data: { name: name.trim() } });
  res.json(user);
});
