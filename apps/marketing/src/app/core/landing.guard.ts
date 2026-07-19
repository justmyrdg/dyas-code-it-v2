import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import type { PublicConfigResponse } from '@dyascodeit/shared';
import { ApiService } from './api.service';

/**
 * Gates "/" on the server-controlled LANDING_MODE env var — unrelated to the admin-toggled
 * PlatformSettings.maintenanceMode, which blocks API access instead. Fails open (renders the
 * normal landing page) if the config fetch errors, so a backend hiccup never hard-locks the
 * marketing site.
 */
export const landingGuard: CanActivateFn = async () => {
  const api = inject(ApiService);
  const router = inject(Router);
  try {
    const config = await firstValueFrom(api.get<PublicConfigResponse>('/config'));
    if (config.landingMode === 'maintenance') return router.createUrlTree(['/maintenance']);
    if (config.landingMode === 'coming_soon') return router.createUrlTree(['/coming-soon']);
    return true;
  } catch {
    return true;
  }
};
