import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@dyascodeit/shared';
import { env } from '../env.js';
import { prisma } from '../prisma.js';

export interface AuthUser {
  id: string;
  role: UserRole;
  name: string;
  email: string;
  avatarUrl: string | null;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const COOKIE_NAME = 'dyas_session';

export function signSession(userId: string): string {
  return jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: '7d' });
}

export function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    secure: env.apiBaseUrl.startsWith('https'),
    maxAge: 7 * 24 * 3600 * 1000,
    path: '/',
  };
}

/** Attaches req.user when a valid session cookie is present; never rejects. */
export async function attachUser(req: Request, _res: Response, next: NextFunction) {
  const token = req.cookies?.[COOKIE_NAME];
  if (token) {
    try {
      const payload = jwt.verify(token, env.jwtSecret) as { sub: string };
      const user = await prisma.user.findUnique({ where: { id: payload.sub } });
      if (user) {
        req.user = {
          id: user.id,
          role: user.role,
          name: user.name,
          email: user.email,
          avatarUrl: user.avatarUrl,
        };
      }
    } catch {
      // invalid/expired token -> anonymous
    }
  }
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.user) return res.status(401).json({ error: 'Not signed in' });
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return res.status(401).json({ error: 'Not signed in' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }
    next();
  };
}
