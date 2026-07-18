import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import type { UserRole } from '@dyascodeit/shared';
import { AuthService } from './auth.service';

async function ensureLoaded(auth: AuthService): Promise<void> {
  if (!auth.loaded()) await auth.refresh();
}

export const authGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await ensureLoaded(auth);
  if (auth.isSignedIn()) return true;
  return router.createUrlTree(['/signin']);
};

export function roleGuard(...roles: UserRole[]): CanActivateFn {
  return async () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    await ensureLoaded(auth);
    if (!auth.isSignedIn()) return router.createUrlTree(['/signin']);
    if (!roles.includes(auth.role()!)) return router.createUrlTree(['/']);
    return true;
  };
}
