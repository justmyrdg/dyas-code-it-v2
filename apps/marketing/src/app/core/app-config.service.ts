import { Injectable, inject, resource } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import type { PublicConfigResponse } from '@dyascodeit/shared';
import { ApiService } from './api.service';

/** Fetched once and shared across the app — currently only the app frontend's origin, for cross-app "Sign in" links. */
@Injectable({ providedIn: 'root' })
export class AppConfigService {
  private api = inject(ApiService);

  private config = resource<PublicConfigResponse, void>({
    loader: () => firstValueFrom(this.api.get<PublicConfigResponse>('/config')),
  });

  /** Falls back to the local dev app origin if the config hasn't loaded yet. */
  appOrigin(): string {
    return this.config.value()?.appOrigin ?? 'http://localhost:4200';
  }
}
